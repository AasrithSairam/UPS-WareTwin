package com.waretwin.api;

import com.waretwin.model.Setting;
import com.waretwin.repo.SettingRepo;
import java.util.Map;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/manual-tap")
public class ManualTapController {
    public static final String KEY = "manual_tap";
    private static volatile boolean on = true;
    private final SettingRepo repo;

    public ManualTapController(SettingRepo repo) {
        this.repo = repo;
    }

    public static boolean isOn() {
        return on;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void loadSaved() {
        on = repo.findById(KEY).map(s -> s.amount != 0).orElse(true);
    }

    @GetMapping
    public Map<String, Object> get() {
        return Map.of("enabled", on);
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> set(@RequestBody Map<String, Boolean> body) {
        on = Boolean.TRUE.equals(body.get("enabled"));
        repo.save(new Setting(KEY, on ? 1 : 0));
        return ResponseEntity.ok(Map.of("enabled", on));
    }
}
