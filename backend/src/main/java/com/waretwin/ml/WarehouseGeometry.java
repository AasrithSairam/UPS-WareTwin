package com.waretwin.ml;

import com.waretwin.model.Box;
import com.waretwin.model.Floor;
import com.waretwin.model.Shelf;
import com.waretwin.model.Truck;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class WarehouseGeometry {
    static final double BAY = 2.2, X0 = 6, ROW_GAP = 9, TRUCK_GAP = 7.5;
    private final List<String> names;
    private final List<Long> truckIds = new ArrayList<>();
    private final Map<Long, Shelf> shelves = new HashMap<>();
    private final Map<Long, Floor> floors = new HashMap<>();

    public WarehouseGeometry(List<Floor> floorList, List<Shelf> shelfList, List<Truck> truckList) {
        floorList.forEach(f -> floors.put(f.id, f));
        shelfList.forEach(s -> shelves.put(s.id, s));
        names = shelfList.stream().map(s -> s.name).distinct().sorted().toList();
        truckList.stream().sorted(Comparator.comparing(t -> t.id)).forEach(t -> truckIds.add(t.id));
    }

    public int floorNumber(Box box) {
        Shelf s = shelves.get(box.shelfId);
        Floor f = s == null ? null : floors.get(s.floorId);
        return f == null ? 1 : f.number;
    }

    public double walk(Box box, Truck truck) {
        Shelf s = shelves.get(box.shelfId);
        int row = s == null ? 0 : Math.max(0, names.indexOf(s.name));
        double rowZ = (row - (names.size() - 1) / 2.0) * ROW_GAP;
        double bx = X0 + (box.bay - 0.5) * BAY;
        double aisle = rowZ + 4.5;
        int ti = Math.max(0, truckIds.indexOf(truck.id));
        double tz = (ti - (truckIds.size() - 1) / 2.0) * TRUCK_GAP;
        double[][] p = { { bx, rowZ + 1.6 }, { bx, aisle }, { 4, aisle }, { 4, tz }, { -1.4, tz } };
        double total = 0;
        for (int i = 1; i < p.length; i++) total += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
        return total;
    }
}