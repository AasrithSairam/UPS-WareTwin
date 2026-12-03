package com.waretwin.api;

import com.waretwin.model.Warehouse;
import com.waretwin.repo.WarehouseRepo;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/warehouses")
public class WarehouseController {
    private final WarehouseRepo repo;

    public WarehouseController(WarehouseRepo repo) {
        this.repo = repo;
    }

    @GetMapping
    public List<Warehouse> list() {
        return repo.findAll();
    }

    @PostMapping
    public Warehouse save(@RequestBody Warehouse item) {
        return repo.save(item);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        repo.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
