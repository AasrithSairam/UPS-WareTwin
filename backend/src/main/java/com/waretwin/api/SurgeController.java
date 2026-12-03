package com.waretwin.api;

import com.waretwin.model.AppUser;
import com.waretwin.model.SurgePlan;
import com.waretwin.plan.Assumptions;
import com.waretwin.plan.SurgeService;
import com.waretwin.repo.SurgePlanRepo;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/surge")
public class SurgeController {
    private final SurgeService service;
    private final SurgePlanRepo plans;

    public SurgeController(SurgeService service, SurgePlanRepo plans) {
        this.service = service;
        this.plans = plans;
    }

    @GetMapping("/defaults")
    public Assumptions defaults() {
        return new Assumptions();
    }

    @PostMapping("/check")
    public ResponseEntity<?> check(@RequestBody SurgeService.Request r) {
        try {
            return ResponseEntity.ok(service.check(r));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PostMapping("/plans")
    public ResponseEntity<?> save(@RequestBody SurgePlan p, HttpServletRequest http) {
        if (p.warehouseId == null || p.optionName == null || p.optionName.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Missing plan details."));
        }
        AppUser me = (AppUser) http.getAttribute("authUser");
        p.id = null;
        p.createdAt = Instant.now();
        p.chosenBy = me == null ? null : me.username;
        return ResponseEntity.ok(plans.save(p));
    }

    @GetMapping("/plans")
    public List<SurgePlan> list(@RequestParam Long warehouseId) {
        return plans.findByWarehouseIdOrderByIdDesc(warehouseId);
    }

    @DeleteMapping("/plans/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        plans.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}