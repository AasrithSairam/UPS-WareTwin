package com.waretwin.api;

import com.waretwin.crew.Assigner;
import com.waretwin.crew.CrewService;
import com.waretwin.crew.Rules;
import com.waretwin.model.AppUser;
import com.waretwin.model.Job;
import com.waretwin.model.Worker;
import com.waretwin.repo.JobRepo;
import com.waretwin.repo.WorkerRepo;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/crew")
public class CrewController {
    private final CrewService crew;
    private final Assigner assigner;
    private final JobRepo jobs;
    private final WorkerRepo workers;

    public CrewController(CrewService crew, Assigner assigner, JobRepo jobs, WorkerRepo workers) {
        this.crew = crew;
        this.assigner = assigner;
        this.jobs = jobs;
        this.workers = workers;
    }

    @GetMapping
    public List<CrewService.Member> list(@RequestParam Long warehouseId) {
        return crew.crew(warehouseId);
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(HttpServletRequest http) {
        AppUser u = (AppUser) http.getAttribute("authUser");
        Worker w = u == null || u.workerId == null ? null : workers.findById(u.workerId).orElse(null);
        if (w == null) return ResponseEntity.badRequest().body(Map.of("message", "This account is not a worker."));
        com.waretwin.crew.CrewService.Member me = crew.member(w.warehouseId, w.id);
        if (me != null) { me.review = false; me.reviewNote = null; }
        return ResponseEntity.ok(me);
    }

    @GetMapping("/rules")
    public Map<String, Object> rules() {
        return Rules.asMap();
    }

    @GetMapping("/suggest")
    public ResponseEntity<?> suggest(@RequestParam Long jobId) {
        try {
            return ResponseEntity.ok(assigner.suggest(jobId));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    public record AssignRequest(Long jobId, Long workerId) {}

    @PostMapping("/assign")
    public ResponseEntity<?> assign(@RequestBody AssignRequest r) {
        Job j = r.jobId() == null ? null : jobs.findById(r.jobId()).orElse(null);
        if (j == null || r.workerId() == null || workers.findById(r.workerId()).isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Choose a job and a worker."));
        }
        if (!"WAITING".equals(j.status)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Only a waiting job can be given to someone."));
        }
        j.workerId = r.workerId();
        return ResponseEntity.ok(jobs.save(j));
    }
}