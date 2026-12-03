package com.waretwin.api;

import com.waretwin.ml.LayoutSnapshot;
import com.waretwin.ml.TimeModel;
import com.waretwin.ml.WarehouseGeometry;
import com.waretwin.model.Box;
import com.waretwin.model.Truck;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/model")
public class ModelController {
    private final TimeModel model;
    private final LayoutSnapshot.Loader loader;

    public ModelController(TimeModel model, LayoutSnapshot.Loader loader) {
        this.model = model;
        this.loader = loader;
    }

    @GetMapping
    public Map<String, Object> info() {
        Map<String, Object> out = new LinkedHashMap<>(model.info());
        out.put("ready", model.ready());
        out.put("minJobs", TimeModel.MIN_JOBS);
        return out;
    }

    @PostMapping("/train")
    public ResponseEntity<?> train() {
        try {
            Map<String, Object> out = new LinkedHashMap<>(model.train());
            out.put("ready", true);
            return ResponseEntity.ok(out);
        } catch (IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    public record AskRequest(Long boxId, Long truckId, Double hour) {}

    @PostMapping("/predict")
    public ResponseEntity<?> predict(@RequestBody AskRequest a) {
        LayoutSnapshot snap = loader.load();
        Box box = a.boxId() == null ? null : snap.boxes.get(a.boxId());
        Truck truck = a.truckId() == null ? null : snap.trucks.get(a.truckId());
        Long wid = box == null ? null : snap.warehouseOfBox(box);
        if (box == null || truck == null || wid == null) return ResponseEntity.badRequest().body(Map.of("message", "Choose a box and a truck."));
        WarehouseGeometry g = snap.geo(wid);
        double hour = a.hour() == null ? TimeModel.hourOf(Instant.now()) : a.hour();
        int floor = g.floorNumber(box);
        double walk = g.walk(box, truck);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("walkMeters", Math.round(walk));
        out.put("floor", floor);
        out.put("heavy", box.heavy);
        out.put("ruleSeconds", TimeModel.rule(floor, box.heavy));
        out.put("modelSeconds", model.ready() ? model.predict(walk, floor, box.heavy, hour) : null);
        return ResponseEntity.ok(out);
    }
}