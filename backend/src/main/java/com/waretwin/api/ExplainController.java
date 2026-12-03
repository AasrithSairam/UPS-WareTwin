package com.waretwin.api;

import com.waretwin.ml.LayoutSnapshot;
import com.waretwin.ml.TimeModel;
import com.waretwin.ml.WarehouseGeometry;
import com.waretwin.model.Box;
import com.waretwin.model.Job;
import com.waretwin.model.Truck;
import com.waretwin.repo.JobRepo;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/jobs")
public class ExplainController {
    private static final double TYPICAL_HOUR = 10.0;

    private final JobRepo jobs;
    private final TimeModel model;
    private final LayoutSnapshot.Loader loader;

    public ExplainController(JobRepo jobs, TimeModel model, LayoutSnapshot.Loader loader) {
        this.jobs = jobs;
        this.model = model;
        this.loader = loader;
    }

    private static Map<String, Object> factor(String label, String detail, double seconds) {
        Map<String, Object> f = new LinkedHashMap<>();
        f.put("label", label);
        f.put("detail", detail);
        f.put("seconds", Math.round(seconds));
        return f;
    }

    @GetMapping("/{id}/explain")
    public ResponseEntity<?> explain(@PathVariable Long id) {
        Job job = jobs.findById(id).orElse(null);
        if (job == null) return ResponseEntity.status(404).body(Map.of("message", "That job does not exist."));
        LayoutSnapshot snap = loader.load();
        Box box = snap.boxes.get(job.boxId);
        Truck truck = snap.trucks.get(job.truckId);
        Long wid = box == null ? null : snap.warehouseOfBox(box);
        if (box == null || truck == null || wid == null) return ResponseEntity.badRequest().body(Map.of("message", "This job's box or truck is no longer in a warehouse."));

        WarehouseGeometry geo = snap.geo(wid);
        double walk = job.walkMeters != null ? job.walkMeters : geo.walk(box, truck);
        int floor = geo.floorNumber(box);
        double hour = TimeModel.hourOf(job.startedAt != null ? job.startedAt : job.createdAt != null ? job.createdAt : Instant.now());

        List<Double> walks = new ArrayList<>();
        for (Box b : snap.boxes.values()) {
            if (!wid.equals(snap.warehouseOfBox(b))) continue;
            for (Truck t : snap.trucks.values()) if (wid.equals(t.warehouseId)) walks.add(geo.walk(b, t));
        }
        Collections.sort(walks);
        double typicalWalk = walks.isEmpty() ? walk : walks.get(walks.size() / 2);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("jobId", job.id);
        out.put("expectedSeconds", job.expectedSeconds);
        out.put("actualSeconds", job.actualSeconds);
        out.put("predictedBy", job.predictedBy);
        out.put("walkMeters", Math.round(walk));
        out.put("typicalWalkMeters", Math.round(typicalWalk));
        out.put("floor", floor);
        out.put("heavy", box.heavy);

        List<Map<String, Object>> factors = new ArrayList<>();
        if (model.ready()) {
            double now = model.predict(walk, floor, box.heavy, hour);
            out.put("method", "MODEL");
            out.put("modelSeconds", Math.round(now));
            out.put("baseSeconds", model.predict(typicalWalk, 1, false, TYPICAL_HOUR));
            factors.add(factor("Walking distance", Math.round(walk) + " m, against a usual " + Math.round(typicalWalk) + " m",
                    now - model.predict(typicalWalk, floor, box.heavy, hour)));
            factors.add(factor("Floor", "Floor " + floor, now - model.predict(walk, 1, box.heavy, hour)));
            factors.add(factor("Heavy box", box.heavy ? "Heavy" : "Normal weight", box.heavy ? now - model.predict(walk, floor, false, hour) : 0));
            factors.add(factor("Time of day", String.format("%02d:%02d", (int) hour, (int) Math.round((hour - Math.floor(hour)) * 60) % 60),
                    now - model.predict(walk, floor, box.heavy, TYPICAL_HOUR)));
        } else {
            out.put("method", "RULE");
            out.put("baseSeconds", 90);
            out.put("modelSeconds", TimeModel.rule(floor, box.heavy));
            factors.add(factor("Floor", "Floor " + floor, 30.0 * (floor - 1)));
            factors.add(factor("Heavy box", box.heavy ? "Heavy" : "Normal weight", box.heavy ? 20 : 0));
        }
        out.put("factors", factors);
        return ResponseEntity.ok(out);
    }
}
