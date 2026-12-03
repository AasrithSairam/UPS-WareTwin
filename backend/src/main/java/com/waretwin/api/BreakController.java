package com.waretwin.api;

import com.waretwin.crew.CrewService;
import com.waretwin.model.AppUser;
import com.waretwin.model.BreakTime;
import com.waretwin.model.Worker;
import com.waretwin.repo.BreakTimeRepo;
import com.waretwin.repo.JobRepo;
import com.waretwin.repo.WorkerRepo;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/breaks")
public class BreakController {
    private final BreakTimeRepo breaks;
    private final WorkerRepo workers;
    private final JobRepo jobs;
    private final CrewService crew;

    public BreakController(BreakTimeRepo breaks, WorkerRepo workers, JobRepo jobs, CrewService crew) {
        this.breaks = breaks;
        this.workers = workers;
        this.jobs = jobs;
        this.crew = crew;
    }

    public record BreakRequest(Long workerId, String type) {}

    private Long who(HttpServletRequest http, Long asked) {
        AppUser u = (AppUser) http.getAttribute("authUser");
        return u != null && "WORKER".equals(u.role) ? u.workerId : asked;
    }

    @PostMapping
    public ResponseEntity<?> start(@RequestBody BreakRequest r, HttpServletRequest http) {
        AppUser caller = (AppUser) http.getAttribute("authUser");
        if (caller != null && "WORKER".equals(caller.role)) {
            return ResponseEntity.status(403).body(Map.of("message", "Breaks are given by your manager."));
        }
        Long id = who(http, r.workerId());
        Worker w = id == null ? null : workers.findById(id).orElse(null);
        if (w == null) return ResponseEntity.badRequest().body(Map.of("message", "Unknown worker."));
        String type = "LUNCH".equalsIgnoreCase(r.type()) ? "LUNCH" : "TEA";
        if (breaks.findFirstByWorkerIdAndEndedAtIsNull(id).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("message", w.name + " is already on a break."));
        }
        if (jobs.findFirstByWorkerIdAndStatusOrderByIdAsc(id, "RUNNING").isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Finish the running job first."));
        }
        BreakTime b = new BreakTime();
        b.workerId = id; b.type = type; b.startedAt = Instant.now(); b.sample = false;
        breaks.save(b);
        return ResponseEntity.ok(crew.member(w.warehouseId, id));
    }

    @PostMapping("/end")
    public ResponseEntity<?> end(@RequestBody BreakRequest r, HttpServletRequest http) {
        Long id = who(http, r.workerId());
        Worker w = id == null ? null : workers.findById(id).orElse(null);
        if (w == null) return ResponseEntity.badRequest().body(Map.of("message", "Unknown worker."));
        BreakTime b = breaks.findFirstByWorkerIdAndEndedAtIsNull(id).orElse(null);
        if (b == null) return ResponseEntity.badRequest().body(Map.of("message", w.name + " is not on a break."));
        b.endedAt = Instant.now();
        breaks.save(b);
        return ResponseEntity.ok(crew.member(w.warehouseId, id));
    }
}