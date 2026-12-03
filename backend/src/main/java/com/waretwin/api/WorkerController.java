package com.waretwin.api;

import com.waretwin.model.Worker;
import com.waretwin.repo.WorkerRepo;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/workers")
public class WorkerController {
    private final WorkerRepo repo;
    private final com.waretwin.repo.AppUserRepo users;
    private final com.waretwin.repo.AuthTokenRepo tokens;

    public WorkerController(WorkerRepo repo, com.waretwin.repo.AppUserRepo users, com.waretwin.repo.AuthTokenRepo tokens) {
        this.repo = repo;
        this.users = users;
        this.tokens = tokens;
    }

    @GetMapping
    public List<Worker> list(@RequestParam(required = false) Long warehouseId) {
        return warehouseId == null ? repo.findAll() : repo.findByWarehouseId(warehouseId);
    }

    @PostMapping
    public Worker save(@RequestBody Worker item) {
        return repo.save(item);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        users.findAll().stream().filter(u -> id.equals(u.workerId)).forEach(u -> tokens.deleteByUserId(u.id));
        users.deleteByWorkerId(id);
        repo.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
