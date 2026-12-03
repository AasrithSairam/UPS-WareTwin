package com.waretwin.api;

import com.waretwin.model.AppUser;
import com.waretwin.repo.AppUserRepo;
import com.waretwin.repo.AuthTokenRepo;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users")
public class UserController {
    private final AppUserRepo users;
    private final AuthTokenRepo tokens;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public UserController(AppUserRepo users, AuthTokenRepo tokens) {
        this.users = users;
        this.tokens = tokens;
    }

    public record NewWorkerLogin(String username, String password, Long workerId) {}

    @PostMapping
    public ResponseEntity<?> create(@RequestBody NewWorkerLogin n) {
        String problem = AuthController.check(new AuthController.Credentials(n.username(), n.password()), 4);
        if (problem != null) return ResponseEntity.badRequest().body(Map.of("message", problem));
        if (n.workerId() == null) return ResponseEntity.badRequest().body(Map.of("message", "Missing worker."));
        String name = n.username().trim().toLowerCase();
        if (users.findByUsername(name).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("message", "That login name is already used."));
        }
        AppUser u = new AppUser();
        u.username = name;
        u.passwordHash = encoder.encode(n.password());
        u.role = "WORKER";
        u.workerId = n.workerId();
        users.save(u);
        return ResponseEntity.ok(Map.of("username", u.username));
    }

    @DeleteMapping("/by-worker/{workerId}")
    public ResponseEntity<Void> deleteForWorker(@PathVariable Long workerId) {
        users.findAll().stream().filter(u -> workerId.equals(u.workerId)).forEach(u -> tokens.deleteByUserId(u.id));
        users.deleteByWorkerId(workerId);
        return ResponseEntity.noContent().build();
    }
}