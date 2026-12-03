package com.waretwin.api;

import com.waretwin.ml.LayoutSnapshot;
import com.waretwin.ml.TimeModel;
import com.waretwin.model.Box;
import com.waretwin.model.Floor;
import com.waretwin.model.Job;
import com.waretwin.model.Order;
import com.waretwin.model.Shelf;
import com.waretwin.model.Truck;
import com.waretwin.repo.BoxRepo;
import com.waretwin.repo.JobRepo;
import com.waretwin.repo.OrderRepo;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/orders")
public class OrderController {
    private final OrderRepo orders;
    private final BoxRepo boxes;
    private final JobRepo jobs;
    private final LayoutSnapshot.Loader loader;
    private final JobController jobController;

    public OrderController(OrderRepo orders, BoxRepo boxes, JobRepo jobs, LayoutSnapshot.Loader loader, JobController jobController) {
        this.orders = orders;
        this.boxes = boxes;
        this.jobs = jobs;
        this.loader = loader;
        this.jobController = jobController;
    }

    public record NewOrder(Long warehouseId, String customer, String city, Long truckId, LocalDate dispatchDate, Integer transitDays, String priority, List<Long> boxIds) {}

    @GetMapping
    public List<Order> list(@RequestParam(required = false) Long warehouseId) {
        return warehouseId == null ? orders.findAll() : orders.findByWarehouseId(warehouseId);
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody NewOrder n) {
        if (n.warehouseId() == null) return bad("Choose a warehouse.");
        if (n.customer() == null || n.customer().isBlank()) return bad("Enter the customer name.");
        if (n.city() == null || n.city().isBlank()) return bad("Enter the city it is going to.");
        LayoutSnapshot snap = loader.load();
        Truck truck = n.truckId() == null ? null : snap.trucks.get(n.truckId());
        if (truck == null || !n.warehouseId().equals(truck.warehouseId)) return bad("Choose the truck this order leaves on.");
        LocalDate today = LocalDate.now(TimeModel.ZONE);
        if (n.dispatchDate() == null || n.dispatchDate().isBefore(today)) return bad("Choose today or a later day.");
        if (n.boxIds() == null || n.boxIds().isEmpty()) return bad("Choose at least one box.");
        Set<String> used = new HashSet<>();
        orders.findByWarehouseId(n.warehouseId()).forEach(o -> used.add(o.orderRef));
        List<Box> chosen = new ArrayList<>();
        String company = null;
        for (Long id : n.boxIds()) {
            Box b = snap.boxes.get(id);
            if (b == null || !n.warehouseId().equals(snap.warehouseOfBox(b))) return bad("A chosen box is not in this warehouse.");
            if (b.orderRef != null && used.contains(b.orderRef)) return bad("Box " + b.label + " already belongs to order " + b.orderRef + ".");
            if (b.client != null && !b.client.isBlank()) {
                if (company != null && !company.equalsIgnoreCase(b.client)) return bad("One order holds one company's boxes. You mixed " + company + " and " + b.client + ".");
                company = b.client;
            }
            chosen.add(b);
        }
        int transit = n.transitDays() == null ? 2 : Math.max(1, Math.min(14, n.transitDays()));
        Order o = new Order();
        o.warehouseId = n.warehouseId();
        o.orderRef = nextRef();
        o.client = company;
        o.customer = n.customer().trim();
        o.city = n.city().trim();
        o.truckId = n.truckId();
        o.dispatchDate = n.dispatchDate();
        o.transitDays = transit;
        o.deliveryDate = n.dispatchDate().plusDays(transit);
        o.priority = n.priority() == null || n.priority().isBlank() ? "NORMAL" : n.priority();
        o.createdAt = Instant.now();
        orders.save(o);
        for (Box b : chosen) b.orderRef = o.orderRef;
        boxes.saveAll(chosen);
        return ResponseEntity.ok(o);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        Order o = orders.findById(id).orElse(null);
        if (o != null) {
            List<Box> mine = boxes.findAll().stream().filter(b -> o.orderRef.equals(b.orderRef)).toList();
            Set<Long> ids = new HashSet<>();
            mine.forEach(b -> { b.orderRef = null; ids.add(b.id); });
            boxes.saveAll(mine);
            jobs.deleteAll(jobs.findAll().stream().filter(j -> !Boolean.TRUE.equals(j.sample) && "WAITING".equals(j.status) && ids.contains(j.boxId)).toList());
            orders.deleteById(id);
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/release")
    public ResponseEntity<?> release(@PathVariable Long id) {
        Order o = orders.findById(id).orElse(null);
        if (o == null) return bad("That order does not exist.");
        Set<Long> hasJob = new HashSet<>();
        for (Job j : jobs.findAll()) if (!Boolean.TRUE.equals(j.sample)) hasJob.add(j.boxId);
        int made = 0;
        List<Long> madeIds = new ArrayList<>();
        for (Box b : boxes.findAll()) {
            if (!o.orderRef.equals(b.orderRef) || hasJob.contains(b.id)) continue;
            Job j = new Job();
            j.boxId = b.id;
            j.truckId = o.truckId;
            j.priority = o.priority;
            ResponseEntity<?> r = jobController.create(j);
            if (r.getStatusCode().is2xxSuccessful() && r.getBody() instanceof Job saved) { made++; madeIds.add(saved.id); }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("created", made);
        out.put("jobIds", madeIds);
        return ResponseEntity.ok(out);
    }

    @GetMapping("/board")
    public Map<String, Object> board(@RequestParam Long warehouseId) {
        LayoutSnapshot snap = loader.load();
        LocalDate today = LocalDate.now(TimeModel.ZONE);
        List<Order> list = orders.findByWarehouseId(warehouseId);
        Set<String> refs = new HashSet<>();
        list.forEach(o -> refs.add(o.orderRef));

        Map<Long, Job> best = new HashMap<>();
        for (Job j : jobs.findAll()) {
            if (Boolean.TRUE.equals(j.sample) || j.boxId == null) continue;
            Job cur = best.get(j.boxId);
            if (cur == null || rank(j) > rank(cur) || (rank(j) == rank(cur) && j.id > cur.id)) best.put(j.boxId, j);
        }

        Map<String, List<Map<String, Object>>> byRef = new LinkedHashMap<>();
        Map<String, List<Job>> jobsByRef = new HashMap<>();
        List<Map<String, Object>> loose = new ArrayList<>();
        List<Box> mine = snap.boxes.values().stream().filter(b -> warehouseId.equals(snap.warehouseOfBox(b))).sorted(Comparator.comparing(b -> b.id)).toList();
        for (Box b : mine) {
            Job j = best.get(b.id);
            String state = j == null ? "STORED" : "DONE".equals(j.status) ? "DONE" : "RUNNING".equals(j.status) ? "RUNNING" : "QUEUED";
            Map<String, Object> v = new LinkedHashMap<>();
            Shelf s = snap.shelves.get(b.shelfId);
            Floor f = s == null ? null : snap.floors.get(s.floorId);
            v.put("id", b.id);
            v.put("label", b.label);
            v.put("product", b.product);
            v.put("client", b.client);
            v.put("orderRef", b.orderRef);
            v.put("staysUntil", b.staysUntil == null ? null : b.staysUntil.toString());
            v.put("receivedOn", b.receivedOn == null ? null : b.receivedOn.toString());
            v.put("origin", b.origin);
            v.put("inboundTruck", b.inboundTruck);
            v.put("bookedBy", b.bookedBy);
            v.put("weightKg", b.weightKg);
            v.put("heavy", b.heavy);
            v.put("where", "Floor " + (f == null ? "?" : f.number) + ", shelf " + (s == null ? "?" : s.name) + ", bay " + b.bay);
            v.put("state", state);
            if (j != null && j.workerId != null && snap.workers.get(j.workerId) != null) v.put("worker", snap.workers.get(j.workerId).name);
            if (b.orderRef != null && refs.contains(b.orderRef)) {
                byRef.computeIfAbsent(b.orderRef, k -> new ArrayList<>()).add(v);
                if (j != null) jobsByRef.computeIfAbsent(b.orderRef, k -> new ArrayList<>()).add(j);
            }
            else loose.add(v);
        }

        List<Map<String, Object>> out = new ArrayList<>();
        int nToday = 0, nTomorrow = 0, nLater = 0, nPast = 0;
        for (Order o : list.stream().sorted(Comparator.comparing((Order x) -> x.dispatchDate).thenComparing(x -> x.orderRef)).toList()) {
            List<Map<String, Object>> bs = byRef.getOrDefault(o.orderRef, List.of());
            int done = 0, running = 0, queued = 0, stored = 0;
            for (Map<String, Object> b : bs) {
                switch ((String) b.get("state")) {
                    case "DONE" -> done++;
                    case "RUNNING" -> running++;
                    case "QUEUED" -> queued++;
                    default -> stored++;
                }
            }
            String status = bs.isEmpty() ? "NOT_RELEASED" : done == bs.size() ? "DONE" : (done + running + queued) > 0 ? "IN_PROGRESS" : "NOT_RELEASED";
            String day = o.dispatchDate.equals(today) ? "TODAY" : o.dispatchDate.equals(today.plusDays(1)) ? "TOMORROW" : o.dispatchDate.isAfter(today) ? "LATER" : "DONE".equals(status) ? "PAST" : "OVERDUE";
            if ("TODAY".equals(day) || "OVERDUE".equals(day)) nToday++;
            else if ("TOMORROW".equals(day)) nTomorrow++;
            else if ("LATER".equals(day)) nLater++;
            else if ("PAST".equals(day)) nPast++;
            Truck t = snap.trucks.get(o.truckId);
            Map<String, Object> v = new LinkedHashMap<>();
            v.put("id", o.id);
            v.put("orderRef", o.orderRef);
            v.put("client", o.client);
            v.put("customer", o.customer);
            v.put("city", o.city);
            v.put("placedAt", o.createdAt == null ? null : o.createdAt.toString());
            v.put("deliveryDate", o.deliveryDate == null ? o.dispatchDate.plusDays(2).toString() : o.deliveryDate.toString());
            v.put("transitDays", o.transitDays == null ? 2 : o.transitDays);
            List<Job> js = jobsByRef.getOrDefault(o.orderRef, List.of());
            Instant truckBy = null, onTruck = null, firstStart = null;
            for (Job jj : js) {
                if (jj.dueAt != null && (truckBy == null || jj.dueAt.isAfter(truckBy))) truckBy = jj.dueAt;
                if (jj.finishedAt != null && (onTruck == null || jj.finishedAt.isAfter(onTruck))) onTruck = jj.finishedAt;
                if (jj.startedAt != null && (firstStart == null || jj.startedAt.isBefore(firstStart))) firstStart = jj.startedAt;
            }
            v.put("truckBy", "DONE".equals(status) ? null : truckBy == null ? null : truckBy.toString());
            v.put("onTruckAt", "DONE".equals(status) && onTruck != null ? onTruck.toString() : null);
            v.put("startedAt", firstStart == null ? null : firstStart.toString());
            v.put("truckId", o.truckId);
            v.put("truck", t == null ? "?" : t.name);
            v.put("dispatchDate", o.dispatchDate.toString());
            v.put("day", day);
            v.put("priority", o.priority);
            v.put("status", status);
            v.put("total", bs.size());
            v.put("done", done);
            v.put("running", running);
            v.put("queued", queued);
            v.put("stored", stored);
            v.put("boxes", bs);
            out.add(v);
        }
        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("today", nToday);
        counts.put("tomorrow", nTomorrow);
        counts.put("later", nLater);
        counts.put("past", nPast);
        counts.put("unassigned", loose.size());
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("today", today.toString());
        res.put("orders", out);
        res.put("unassigned", loose);
        res.put("counts", counts);
        return res;
    }

    private static int rank(Job j) {
        return "DONE".equals(j.status) ? 3 : "RUNNING".equals(j.status) ? 2 : 1;
    }

    private String nextRef() {
        int max = 1000;
        for (Order o : orders.findAll()) {
            try { max = Math.max(max, Integer.parseInt(o.orderRef.replace("ORD-", ""))); } catch (RuntimeException ignored) {  }
        }
        return "ORD-" + (max + 1);
    }

    private static ResponseEntity<?> bad(String message) {
        return ResponseEntity.badRequest().body(Map.of("message", message));
    }
}
