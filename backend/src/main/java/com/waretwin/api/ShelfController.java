package com.waretwin.api;

import com.waretwin.model.Shelf;
import com.waretwin.repo.ShelfRepo;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/shelves")
public class ShelfController {
    private final ShelfRepo repo;

    public ShelfController(ShelfRepo repo) {
        this.repo = repo;
    }

    @GetMapping
    public List<Shelf> list(@RequestParam(required = false) Long floorId) {
        return floorId == null ? repo.findAll() : repo.findByFloorId(floorId);
    }

    @PostMapping
    public Shelf save(@RequestBody Shelf item) {
        return repo.save(item);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        repo.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
