package com.waretwin.api;

import com.waretwin.model.Floor;
import com.waretwin.repo.FloorRepo;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/floors")
public class FloorController {
    private final FloorRepo repo;

    public FloorController(FloorRepo repo) {
        this.repo = repo;
    }

    @GetMapping
    public List<Floor> list(@RequestParam(required = false) Long warehouseId) {
        return warehouseId == null ? repo.findAll() : repo.findByWarehouseId(warehouseId);
    }

    @PostMapping
    public Floor save(@RequestBody Floor item) {
        return repo.save(item);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        repo.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
