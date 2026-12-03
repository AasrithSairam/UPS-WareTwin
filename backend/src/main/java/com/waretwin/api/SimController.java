package com.waretwin.api;

import com.waretwin.sim.DaySimulator;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/sim")
public class SimController {
    private final DaySimulator simulator;

    public SimController(DaySimulator simulator) {
        this.simulator = simulator;
    }

    @PostMapping("/day")
    public ResponseEntity<?> day(@RequestBody DaySimulator.Request r) {
        try {
            return ResponseEntity.ok(simulator.run(r));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}