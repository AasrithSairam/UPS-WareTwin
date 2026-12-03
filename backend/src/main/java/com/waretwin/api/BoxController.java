package com.waretwin.api;

import com.waretwin.ml.LayoutSnapshot;
import com.waretwin.ml.TimeModel;
import com.waretwin.model.Box;
import com.waretwin.model.Floor;
import com.waretwin.model.Shelf;
import com.waretwin.repo.BoxRepo;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/boxes")
public class BoxController {
    private final BoxRepo repo;
    private final LayoutSnapshot.Loader loader;

    public BoxController(BoxRepo repo, LayoutSnapshot.Loader loader) {
        this.repo = repo;
        this.loader = loader;
    }

    @GetMapping
    public List<Box> list(@RequestParam(required = false) Long shelfId) {
        return shelfId == null ? repo.findAll() : repo.findByShelfId(shelfId);
    }

    @PostMapping
    public Box save(@RequestBody Box item) {
        return repo.save(item);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        repo.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    private static String blank(String v) {
        return v == null || v.isBlank() ? null : v.trim();
    }

    public record Receive(Long warehouseId, String client, String product, String category, Double weightKg, Integer count, Integer stayDays, Long shelfId, String origin, String inboundTruck, String bookedBy) {}

    @PostMapping("/receive")
    public ResponseEntity<?> receive(@RequestBody Receive r) {
        if (r.warehouseId() == null) return bad("Choose a warehouse.");
        if (r.client() == null || r.client().isBlank()) return bad("Enter the company these boxes belong to.");
        if (r.product() == null || r.product().isBlank()) return bad("Enter what is in the boxes.");
        int count = r.count() == null ? 1 : r.count();
        if (count < 1 || count > 60) return bad("Receive between 1 and 60 boxes at a time.");
        int stay = r.stayDays() == null ? 14 : Math.max(1, Math.min(365, r.stayDays()));

        LayoutSnapshot snap = loader.load();
        Set<String> taken = new HashSet<>();
        for (Box b : snap.boxes.values()) taken.add(b.shelfId + ":" + b.bay);

        List<Shelf> shelves = snap.shelves.values().stream()
                .filter(s -> {
                    Floor f = snap.floors.get(s.floorId);
                    return f != null && r.warehouseId().equals(f.warehouseId) && (r.shelfId() == null || r.shelfId().equals(s.id));
                })
                .sorted(Comparator.comparingInt((Shelf s) -> snap.floors.get(s.floorId).number).thenComparing(s -> s.name))
                .toList();
        List<Object[]> spots = new ArrayList<>();
        for (Shelf s : shelves) {
            for (int bay = 1; bay <= s.bays && spots.size() < count; bay++) {
                if (!taken.contains(s.id + ":" + bay)) spots.add(new Object[] { s, bay });
            }
        }
        if (spots.size() < count) {
            return bad("Only " + spots.size() + " free spots " + (r.shelfId() == null ? "in this warehouse" : "on that shelf") + ". Choose fewer boxes, another shelf, or add shelves on the Setup screen.");
        }

        LocalDate today = LocalDate.now(TimeModel.ZONE);
        double kg = r.weightKg() == null ? 0 : r.weightKg();
        List<Box> made = new ArrayList<>();
        for (Object[] spot : spots) {
            Shelf s = (Shelf) spot[0];
            Box b = new Box();
            b.shelfId = s.id;
            b.bay = (Integer) spot[1];
            b.label = s.name + b.bay;
            b.client = r.client().trim();
            b.product = r.product().trim();
            b.category = r.category() == null || r.category().isBlank() ? null : r.category().trim();
            b.weightKg = kg > 0 ? kg : null;
            b.heavy = kg >= 20;
            b.origin = blank(r.origin());
            b.inboundTruck = blank(r.inboundTruck());
            b.bookedBy = blank(r.bookedBy());
            b.receivedOn = today;
            b.staysUntil = today.plusDays(stay);
            b = repo.save(b);
            b.nfcCode = "BOX-" + String.format("%04d", b.id);
            made.add(repo.save(b));
        }
        return ResponseEntity.ok(Map.of("created", made.size(), "boxes", made));
    }

    private static ResponseEntity<?> bad(String message) {
        return ResponseEntity.badRequest().body(Map.of("message", message));
    }
}
