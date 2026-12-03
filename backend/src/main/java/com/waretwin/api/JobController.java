package com.waretwin.api;

import com.waretwin.crew.Rules;
import com.waretwin.model.Box;
import com.waretwin.model.Floor;
import com.waretwin.model.Job;
import com.waretwin.model.Shelf;
import com.waretwin.repo.BoxRepo;
import com.waretwin.repo.FloorRepo;
import com.waretwin.repo.JobRepo;
import com.waretwin.repo.ShelfRepo;
import java.time.Instant;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/jobs")
public class JobController {
    private final JobRepo jobs;
    private final BoxRepo boxes;
    private final ShelfRepo shelves;
    private final FloorRepo floors;
    private final com.waretwin.ml.TimeModel model;
    private final com.waretwin.ml.LayoutSnapshot.Loader loader;

    public JobController(JobRepo jobs, BoxRepo boxes, ShelfRepo shelves, FloorRepo floors, com.waretwin.ml.TimeModel model, com.waretwin.ml.LayoutSnapshot.Loader loader) {
        this.jobs = jobs;
        this.boxes = boxes;
        this.shelves = shelves;
        this.floors = floors;
        this.model = model;
        this.loader = loader;
    }

    @GetMapping
    public List<Job> list(jakarta.servlet.http.HttpServletRequest http,
                          @RequestParam(name = "all", required = false) Boolean includeSample,
                          @RequestParam(required = false) String since) {
        com.waretwin.model.AppUser me = (com.waretwin.model.AppUser) http.getAttribute("authUser");
        Instant from = since == null || since.isBlank() ? null : Instant.parse(since);
        List<Job> all = jobs.findAllByOrderByIdDesc().stream()
                .filter(j -> Boolean.TRUE.equals(includeSample) || !Boolean.TRUE.equals(j.sample))
                .filter(j -> from == null || (j.createdAt != null && !j.createdAt.isBefore(from)))
                .toList();
        if (me != null && "WORKER".equals(me.role)) {
            return all.stream().filter(j -> me.workerId != null && me.workerId.equals(j.workerId)).toList();
        }
        return all;
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Job job) {
        if (job.boxId == null || job.truckId == null) {
            return ResponseEntity.badRequest().body("Choose a box and a truck.");
        }
        Box box = boxes.findById(job.boxId).orElse(null);
        if (box == null) {
            return ResponseEntity.badRequest().body("That box does not exist.");
        }
        job.id = null;
        job.status = "WAITING";
        job.createdAt = Instant.now();
        job.startedAt = null;
        job.finishedAt = null;
        job.actualSeconds = null;
        if (job.priority == null || job.priority.isBlank()) {
            job.priority = "NORMAL";
        }
        job.sample = false;
        if (job.dueAt == null) {
            int minutes = "URGENT".equals(job.priority) ? Rules.URGENT_DEADLINE_MIN : "LOW".equals(job.priority) ? Rules.LOW_DEADLINE_MIN : Rules.NORMAL_DEADLINE_MIN;
            job.dueAt = job.createdAt.plusSeconds(minutes * 60L);
        } else if (!job.dueAt.isAfter(job.createdAt)) {
            return ResponseEntity.badRequest().body("The due time must be in the future.");
        }
        job.expectedSeconds = estimate(box);
        job.predictedBy = "RULE";
        com.waretwin.ml.LayoutSnapshot snap = loader.load();
        com.waretwin.model.Truck truck = snap.trucks.get(job.truckId);
        Long wid = snap.warehouseOfBox(box);
        if (truck != null && wid != null) {
            com.waretwin.ml.WarehouseGeometry geo = snap.geo(wid);
            double walk = geo.walk(box, truck);
            job.walkMeters = (int) Math.round(walk);
            if (model.ready()) {
                job.expectedSeconds = model.predict(walk, geo.floorNumber(box), box.heavy, com.waretwin.ml.TimeModel.hourOf(job.createdAt));
                job.predictedBy = "MODEL";
            }
        }
        return ResponseEntity.ok(jobs.save(job));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        jobs.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    private int estimate(Box box) {
        int seconds = 90;
        Shelf shelf = shelves.findById(box.shelfId).orElse(null);
        Floor floor = shelf == null ? null : floors.findById(shelf.floorId).orElse(null);
        if (floor != null && floor.number > 1) {
            seconds += 30 * (floor.number - 1);
        }
        if (box.heavy) {
            seconds += 20;
        }
        return seconds;
    }
}