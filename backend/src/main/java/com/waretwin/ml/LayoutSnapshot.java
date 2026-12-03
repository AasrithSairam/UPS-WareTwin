package com.waretwin.ml;

import com.waretwin.model.Box;
import com.waretwin.model.Floor;
import com.waretwin.model.Shelf;
import com.waretwin.model.Truck;
import com.waretwin.model.Worker;
import com.waretwin.repo.BoxRepo;
import com.waretwin.repo.FloorRepo;
import com.waretwin.repo.ShelfRepo;
import com.waretwin.repo.TruckRepo;
import com.waretwin.repo.WorkerRepo;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

public class LayoutSnapshot {
    public final Map<Long, Box> boxes;
    public final Map<Long, Shelf> shelves;
    public final Map<Long, Floor> floors;
    public final Map<Long, Truck> trucks;
    public final Map<Long, Worker> workers;
    private final Map<Long, WarehouseGeometry> geo = new HashMap<>();

    LayoutSnapshot(List<Box> b, List<Shelf> s, List<Floor> f, List<Truck> t, List<Worker> w) {
        boxes = b.stream().collect(Collectors.toMap(x -> x.id, Function.identity()));
        shelves = s.stream().collect(Collectors.toMap(x -> x.id, Function.identity()));
        floors = f.stream().collect(Collectors.toMap(x -> x.id, Function.identity()));
        trucks = t.stream().collect(Collectors.toMap(x -> x.id, Function.identity()));
        workers = w.stream().collect(Collectors.toMap(x -> x.id, Function.identity()));
    }

    public Long warehouseOfBox(Box box) {
        Shelf s = shelves.get(box.shelfId);
        Floor f = s == null ? null : floors.get(s.floorId);
        return f == null ? null : f.warehouseId;
    }

    public WarehouseGeometry geo(Long warehouseId) {
        return geo.computeIfAbsent(warehouseId, id -> {
            List<Floor> fl = floors.values().stream().filter(x -> id.equals(x.warehouseId)).toList();
            List<Long> ids = fl.stream().map(x -> x.id).toList();
            List<Shelf> sh = shelves.values().stream().filter(x -> ids.contains(x.floorId)).toList();
            List<Truck> tr = trucks.values().stream().filter(x -> id.equals(x.warehouseId)).toList();
            return new WarehouseGeometry(fl, sh, tr);
        });
    }

    @Component
    public static class Loader {
        private final BoxRepo boxes; private final ShelfRepo shelves; private final FloorRepo floors;
        private final TruckRepo trucks; private final WorkerRepo workers;

        public Loader(BoxRepo b, ShelfRepo s, FloorRepo f, TruckRepo t, WorkerRepo w) {
            boxes = b; shelves = s; floors = f; trucks = t; workers = w;
        }

        public LayoutSnapshot load() {
            return new LayoutSnapshot(boxes.findAll(), shelves.findAll(), floors.findAll(), trucks.findAll(), workers.findAll());
        }
    }
}