package com.waretwin.api;

import com.waretwin.model.DemandSignal;
import com.waretwin.plan.DemandService;
import com.waretwin.plan.LiveResearch;
import com.waretwin.repo.DemandSignalRepo;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/demand")
public class DemandController {
    private final DemandService service;
    private final DemandSignalRepo signals;
    private final LiveResearch live;

    public DemandController(DemandService service, DemandSignalRepo signals, LiveResearch live) {
        this.service = service;
        this.signals = signals;
        this.live = live;
    }

    @PostMapping("/refresh")
    public Map<String, Object> refresh(@RequestParam Long warehouseId) {
        try {
            return live.refresh(warehouseId);
        } catch (Exception e) {
            Throwable c = e; while (c.getCause() != null) c = c.getCause();
            e.printStackTrace();
            Map<String, Object> out = new java.util.LinkedHashMap<>();
            out.put("searches", 0); out.put("reached", 0); out.put("holidaysFound", 0); out.put("added", 0);
            out.put("when", java.time.LocalTime.now().withNano(0).toString());
            out.put("problems", List.of("Server error: " + c.getClass().getSimpleName() + ": " + c.getMessage()));
            out.put("online", false);
            return out;
        }
    }

    @GetMapping("/forecast")
    public Map<String, Object> forecast(@RequestParam Long warehouseId) {
        live.purgeBuiltIn(warehouseId);
        return service.forecast(warehouseId);
    }

    @GetMapping("/signals")
    public List<DemandSignal> list(@RequestParam Long warehouseId) {
        live.purgeBuiltIn(warehouseId);
        return signals.findByWarehouseIdOrderByStartDateAsc(warehouseId);
    }

    @PostMapping("/signals")
    public ResponseEntity<?> save(@RequestBody DemandSignal s) {
        if (s.warehouseId == null || s.title == null || s.title.isBlank()) return bad("Give the signal a short title.");
        if (s.startDate == null || s.endDate == null) return bad("Choose the first and last day.");
        if (s.endDate.isBefore(s.startDate)) return bad("The last day must not be before the first day.");
        if (s.liftLow == null || s.liftHigh == null || s.liftLow < 0 || s.liftHigh < s.liftLow || s.liftHigh > 500) {
            return bad("Enter the extra orders as percentages, for example 10 to 30. The second number must not be smaller than the first.");
        }
        s.id = null;
        if (s.note != null && s.note.length() > 250) s.note = s.note.substring(0, 247) + "...";
        s.origin = "USER";
        if (s.kind == null || !s.kind.equals("NEWS")) s.kind = "CALENDAR";
        if (s.confidence == null || !List.of("HIGH", "MEDIUM", "LOW").contains(s.confidence)) s.confidence = "MEDIUM";
        return ResponseEntity.ok(signals.save(s));
    }

    @DeleteMapping("/signals/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        signals.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    private static ResponseEntity<?> bad(String m) {
        return ResponseEntity.badRequest().body(Map.of("message", m));
    }
}