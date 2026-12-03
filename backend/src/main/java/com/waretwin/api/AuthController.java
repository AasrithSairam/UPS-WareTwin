package com.waretwin.api;

import com.waretwin.model.AppUser;
import com.waretwin.model.AuthToken;
import com.waretwin.model.Worker;
import com.waretwin.repo.AppUserRepo;
import com.waretwin.repo.AuthTokenRepo;
import com.waretwin.repo.WorkerRepo;
import jakarta.servlet.http.HttpServletRequest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AppUserRepo users;
    private final AuthTokenRepo tokens;
    private final WorkerRepo workers;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    private final SecureRandom random = new SecureRandom();

    public AuthController(AppUserRepo users, AuthTokenRepo tokens, WorkerRepo workers) {
        this.users = users;
        this.tokens = tokens;
        this.workers = workers;
    }

    public record Credentials(String username, String password) {}

    @GetMapping("/status")
    public Map<String, Boolean> status() {
        return Map.of("hasManager", users.existsByRole("MANAGER"));
    }

    @PostMapping("/first-manager")
    public ResponseEntity<?> firstManager(@RequestBody Credentials c) {
        if (users.existsByRole("MANAGER")) {
            return ResponseEntity.status(403).body(Map.of("message", "A manager already exists. Please log in."));
        }
        String problem = check(c, 6);
        if (problem != null) return ResponseEntity.badRequest().body(Map.of("message", problem));
        AppUser u = new AppUser();
        u.username = c.username().trim().toLowerCase();
        u.passwordHash = encoder.encode(c.password());
        u.role = "MANAGER";
        users.save(u);
        return ResponseEntity.ok(session(u));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Credentials c) {
        AppUser u = c.username() == null ? null : users.findByUsername(c.username().trim().toLowerCase()).orElse(null);
        if (u == null || c.password() == null || !encoder.matches(c.password(), u.passwordHash)) {
            return ResponseEntity.status(401).body(Map.of("message", "Wrong name or password."));
        }
        return ResponseEntity.ok(session(u));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest req) {
        String h = req.getHeader("Authorization");
        if (h != null && h.startsWith("Bearer ")) tokens.deleteById(h.substring(7));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    public Map<String, Object> me(HttpServletRequest req) {
        return describe((AppUser) req.getAttribute("authUser"));
    }

    static String check(Credentials c, int minPassword) {
        if (c.username() == null || c.username().trim().length() < 3) return "Login name needs at least 3 letters.";
        if (c.password() == null || c.password().length() < minPassword) return "Password needs at least " + minPassword + " characters.";
        return null;
    }

    private Map<String, Object> session(AppUser u) {
        byte[] raw = new byte[32];
        random.nextBytes(raw);
        AuthToken t = new AuthToken();
        t.token = HexFormat.of().formatHex(raw);
        t.userId = u.id;
        t.createdAt = Instant.now();
        tokens.save(t);
        Map<String, Object> out = describe(u);
        out.put("token", t.token);
        return out;
    }

    private Map<String, Object> describe(AppUser u) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("username", u.username);
        out.put("role", u.role);
        out.put("workerId", u.workerId);
        Worker w = u.workerId == null ? null : workers.findById(u.workerId).orElse(null);
        out.put("name", w != null ? w.name : u.username);
        return out;
    }
}