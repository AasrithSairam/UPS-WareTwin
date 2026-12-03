package com.waretwin.api;

import com.waretwin.model.Truck;
import com.waretwin.repo.TruckRepo;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/trucks")
public class TruckController {
    private final TruckRepo repo;

    public TruckController(TruckRepo repo) {
        this.repo = repo;
    }

    @GetMapping
    public List<Truck> list(@RequestParam(required = false) Long warehouseId) {
        return warehouseId == null ? repo.findAll() : repo.findByWarehouseId(warehouseId);
    }

    @PostMapping
    public Truck save(@RequestBody Truck item) {
        return repo.save(item);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        repo.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
