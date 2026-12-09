package com.waretwin.api;

import com.waretwin.crew.Rules;
import com.waretwin.model.Setting;
import com.waretwin.repo.SettingRepo;
import java.util.List;
import java.util.Map;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/settings")
public class SettingsController {
    private final SettingRepo repo;

    public SettingsController(SettingRepo repo) {
        this.repo = repo;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void loadSaved() {
        for (Setting s : repo.findAll()) {
            if (Rules.known(s.name)) Rules.apply(s.name, s.amount);
        }
    }

    @GetMapping
    public List<Map<String, Object>> list() {
        return Rules.describe();
    }

    @PostMapping
    public ResponseEntity<?> save(@RequestBody Map<String, Double> changes) {
        String problem = Rules.check(changes);
        if (problem != null) return ResponseEntity.badRequest().body(Map.of("message", problem));
        for (Map.Entry<String, Double> e : changes.entrySet()) {
            Rules.apply(e.getKey(), e.getValue());
            if (Math.abs(Rules.valueOf(e.getKey()) - Rules.defaultOf(e.getKey())) < 1e-9) repo.deleteById(e.getKey());
            else repo.save(new Setting(e.getKey(), Rules.valueOf(e.getKey())));
        }
        return ResponseEntity.ok(Rules.describe());
    }

    @PostMapping("/reset")
    public List<Map<String, Object>> reset() {
        Rules.resetAll();
        for (Setting s : repo.findAll()) if (!ManualTapController.KEY.equals(s.name)) repo.deleteById(s.name);
        return Rules.describe();
    }
}
