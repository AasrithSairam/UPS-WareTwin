package com.waretwin.plan;

import com.waretwin.crew.CrewService;
import com.waretwin.ml.LayoutSnapshot;
import com.waretwin.ml.TimeModel;
import com.waretwin.model.Box;
import com.waretwin.model.Floor;
import com.waretwin.model.Job;
import com.waretwin.model.Shelf;
import com.waretwin.repo.JobRepo;
import com.waretwin.repo.WarehouseRepo;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;

@Service
public class SurgeService {
    public static class Request {
        public Long warehouseId;
        public String product;
        public Integer boxes;
        public String arrival;
        public String shipBy;
        public Long otherWarehouseId;
        public Assumptions assumptions;
    }

    private static class Site {
        Long id; String name;
        int spots, occupied, free;
        int workers, crewJobs, baselineJobs, spareJobs, perPartTimer, historyDays;
        double avgJobSeconds, workHours;
    }

    public static class Option {
        public String name;
        public int roomShort, handsShort, lateOrders, total;
        public int overflow, moved, hired;
        public List<Object[]> parts = new ArrayList<>();
    }

    private final JobRepo jobs;
    private final WarehouseRepo warehouses;
    private final LayoutSnapshot.Loader loader;
    private final CrewService crew;

    public SurgeService(JobRepo jobs, WarehouseRepo warehouses, LayoutSnapshot.Loader loader, CrewService crew) {
        this.jobs = jobs;
        this.warehouses = warehouses;
        this.loader = loader;
        this.crew = crew;
    }

    public Map<String, Object> check(Request r) {
        Assumptions a = r.assumptions == null ? new Assumptions() : r.assumptions;
        if (r.warehouseId == null) throw new IllegalArgumentException("Choose a warehouse.");
        if (r.boxes == null || r.boxes < 1) throw new IllegalArgumentException("Enter how many boxes are coming.");
        Instant from, to;
        try { from = Instant.parse(r.arrival); to = Instant.parse(r.shipBy); }
        catch (Exception e) { throw new IllegalArgumentException("Enter the arrival time and the ship-by time."); }
        if (!to.isAfter(from)) throw new IllegalArgumentException("The ship-by time must be after the arrival time.");

        LayoutSnapshot snap = loader.load();
        List<Job> allJobs = jobs.findAll();
        Site here = site(r.warehouseId, from, to, a, snap, allJobs);
        if (here.workHours <= 0) throw new IllegalArgumentException("That time window has no working hours (shifts are " + a.shiftStartHour + ":00 to " + a.shiftEndHour + ":00, closed on Sundays).");

        Site other = null;
        if (r.otherWarehouseId != null && !r.otherWarehouseId.equals(r.warehouseId)) {
            other = site(r.otherWarehouseId, from, to, a, snap, allJobs);
        } else if (r.otherWarehouseId == null) {
            other = warehouses.findAll().stream().filter(w -> !w.id.equals(r.warehouseId))
                    .map(w -> site(w.id, from, to, a, snap, allJobs))
                    .max(Comparator.comparingInt((Site s) -> s.free)).orElse(null);
        }
        int moveCap = other == null ? 0 : Math.min(r.boxes, Math.min(other.free + a.overflowSpots, other.spareJobs / 2));

        int boxes = r.boxes;
        int roomShort0 = Math.max(0, boxes - here.free);
        int handsShort0 = Math.max(0, boxes * 2 - here.spareJobs);

        List<Option> options = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        if (roomShort0 == 0 && handsShort0 == 0) {
            options.add(eval("No action needed", 0, 0, 0, boxes, here, a));
        } else {
            add(options, seen, eval("Do nothing", 0, 0, 0, boxes, here, a));
            if (roomShort0 > 0) {
                int ovf = Math.min(a.overflowSpots, roomShort0);
                add(options, seen, eval("Use the overflow area (" + ovf + " boxes on the floor)", ovf, 0, 0, boxes, here, a));
            }
            if (handsShort0 > 0) {
                int n = (int) Math.ceil(handsShort0 / (double) Math.max(1, here.perPartTimer));
                add(options, seen, eval("Hire " + n + " part-timer" + (n == 1 ? "" : "s") + " for the period", 0, 0, n, boxes, here, a));
            }
            if (other != null && moveCap > 0) {
                int enough = Math.min(moveCap, Math.max(roomShort0, (int) Math.ceil(handsShort0 / 2.0)));
                add(options, seen, eval("Move " + enough + " boxes to " + other.name, 0, enough, 0, boxes, here, a));
                int all = Math.min(boxes, moveCap);
                if (all > enough) add(options, seen, eval("Move " + all + " boxes to " + other.name, 0, all, 0, boxes, here, a));

                int ovf2 = Math.min(a.overflowSpots, roomShort0);
                int m2 = Math.min(moveCap, Math.max(roomShort0 - ovf2, (int) Math.ceil(handsShort0 / 2.0)));
                int hs2 = Math.max(0, (boxes - m2) * 2 - here.spareJobs);
                int n2 = (int) Math.ceil(hs2 / (double) Math.max(1, here.perPartTimer));
                if (m2 > 0 && (ovf2 > 0 || n2 > 0)) {
                    add(options, seen, eval("Overflow area, move " + m2 + " to " + other.name + (n2 > 0 ? ", hire " + n2 : ""), ovf2, m2, n2, boxes, here, a));
                }
                int m3 = Math.min(moveCap, roomShort0);
                int hs3 = Math.max(0, (boxes - m3) * 2 - here.spareJobs);
                int n3 = (int) Math.ceil(hs3 / (double) Math.max(1, here.perPartTimer));
                if (m3 > 0 && n3 > 0) add(options, seen, eval("Move " + m3 + " to " + other.name + ", hire " + n3 + " part-timer" + (n3 == 1 ? "" : "s"), 0, m3, n3, boxes, here, a));
            }
        }

        int rec = 0;
        for (int i = 1; i < options.size(); i++) {
            Option o = options.get(i), best = options.get(rec);
            boolean oOk = o.lateOrders == 0, bOk = best.lateOrders == 0;
            if ((oOk && !bOk) || (oOk == bOk && o.total < best.total)) rec = i;
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("warehouse", here.name);
        out.put("boxes", boxes);
        out.put("workHours", Math.round(here.workHours * 10) / 10.0);
        Map<String, Object> room = new LinkedHashMap<>();
        room.put("free", here.free); room.put("needed", boxes); room.put("short", roomShort0);
        room.put("spots", here.spots); room.put("occupied", here.occupied);
        out.put("room", room);
        Map<String, Object> hands = new LinkedHashMap<>();
        hands.put("spare", here.spareJobs); hands.put("needed", boxes * 2); hands.put("short", handsShort0);
        hands.put("workers", here.workers); hands.put("crewJobs", here.crewJobs); hands.put("usualJobs", here.baselineJobs);
        hands.put("avgJobSeconds", Math.round(here.avgJobSeconds)); hands.put("historyDays", here.historyDays);
        hands.put("perPartTimer", here.perPartTimer);
        out.put("hands", hands);
        if (other != null) {
            Map<String, Object> o = new LinkedHashMap<>();
            o.put("name", other.name); o.put("free", other.free); o.put("spareJobs", other.spareJobs);
            o.put("canTake", moveCap);
            out.put("other", o);
        }
        out.put("options", options);
        out.put("recommended", rec);
        out.put("profit", (int) Math.round(boxes * a.profitPerBox));
        out.put("assumptions", a);
        return out;
    }

    private void add(List<Option> list, Set<String> seen, Option o) {
        if (seen.add(o.overflow + "/" + o.moved + "/" + o.hired)) list.add(o);
    }

    private Option eval(String name, int overflow, int moved, int hired, int boxes, Site here, Assumptions a) {
        Option o = new Option();
        o.name = name; o.overflow = overflow; o.moved = moved; o.hired = hired;
        int stay = boxes - moved;
        o.roomShort = Math.max(0, stay - (here.free + overflow));
        o.handsShort = Math.max(0, stay * 2 - (here.spareJobs + hired * here.perPartTimer));
        o.lateOrders = Math.min(stay, Math.max(o.roomShort, (int) Math.ceil(o.handsShort / 2.0)));
        if (overflow > 0) o.parts.add(new Object[] { "Using the overflow area (" + overflow + " x $" + money(a.insideMoveCostPerBox) + ")", (int) Math.round(overflow * a.insideMoveCostPerBox), "amber" });
        if (moved > 0) {
            int trips = (int) Math.ceil(moved / (double) Math.max(1, a.boxesPerTruck));
            o.parts.add(new Object[] { "Transport (" + trips + " trip" + (trips == 1 ? "" : "s") + ", " + Math.round(trips * a.distanceKm) + " km x $" + money(a.costPerKm) + ")", (int) Math.round(trips * a.distanceKm * a.costPerKm), "info" });
            o.parts.add(new Object[] { "Loading and unloading (" + trips + " x 2 workers x 2 h x $" + money(a.handlingWage) + ")", (int) Math.round(trips * 2 * 2 * a.handlingWage), "amber" });
        }
        if (hired > 0) {
            double hours = Math.round(here.workHours * 10) / 10.0;
            o.parts.add(new Object[] { "Hiring (" + hired + " x " + hours + " h x $" + money(a.partTimerWage) + ")", (int) Math.round(hired * here.workHours * a.partTimerWage), "brown" });
        }
        if (o.lateOrders > 0) o.parts.add(new Object[] { "Late penalty (" + o.lateOrders + " x $" + money(a.lateOrderPenalty) + ")", (int) Math.round(o.lateOrders * a.lateOrderPenalty), "bad" });
        o.total = o.parts.stream().mapToInt(p -> (Integer) p[1]).sum();
        return o;
    }

    private static String money(double d) { return d == Math.rint(d) ? String.valueOf((long) d) : String.format("%.2f", d); }

    private Site site(Long wid, Instant from, Instant to, Assumptions a, LayoutSnapshot snap, List<Job> allJobs) {
        Site s = new Site();
        s.id = wid;
        s.name = warehouses.findById(wid).map(w -> w.name).orElse("Warehouse " + wid);

        List<Floor> fl = snap.floors.values().stream().filter(f -> wid.equals(f.warehouseId)).toList();
        Set<Long> floorIds = new HashSet<>();
        fl.forEach(f -> floorIds.add(f.id));
        List<Shelf> shelves = snap.shelves.values().stream().filter(x -> floorIds.contains(x.floorId)).toList();
        s.spots = shelves.stream().mapToInt(x -> x.bays).sum();
        Set<Long> shelfIds = new HashSet<>();
        shelves.forEach(x -> shelfIds.add(x.id));
        s.occupied = (int) snap.boxes.values().stream().filter((Box b) -> shelfIds.contains(b.shelfId)).count();
        s.free = Math.max(0, s.spots - s.occupied);

        double raw = 0, effective = 0, shiftFractions = 0;
        double shiftSeconds = Math.max(1, (a.shiftEndHour - a.shiftStartHour) * 3600.0);
        LocalDate day = from.atZone(TimeModel.ZONE).toLocalDate();
        LocalDate last = to.atZone(TimeModel.ZONE).toLocalDate();
        for (; !day.isAfter(last); day = day.plusDays(1)) {
            if (day.getDayOfWeek().getValue() == 7) continue;
            Instant ss = day.atTime(a.shiftStartHour, 0).atZone(TimeModel.ZONE).toInstant();
            Instant se = day.atTime(a.shiftEndHour, 0).atZone(TimeModel.ZONE).toInstant();
            Instant o1 = ss.isAfter(from) ? ss : from, o2 = se.isBefore(to) ? se : to;
            if (!o2.isAfter(o1)) continue;
            double sec = ChronoUnit.SECONDS.between(o1, o2);
            raw += sec;
            effective += sec * (1 - a.breakMinutes * 60.0 / shiftSeconds);
            shiftFractions += sec / shiftSeconds;
        }
        s.workHours = raw / 3600.0;

        Instant since = Instant.now().minus(30, ChronoUnit.DAYS);
        List<Job> done = allJobs.stream().filter(j -> "DONE".equals(j.status) && j.startedAt != null && !j.startedAt.isBefore(since)
                && j.actualSeconds != null && j.actualSeconds >= 10 && j.actualSeconds <= 3600).filter(j -> {
            Box b = snap.boxes.get(j.boxId);
            return b != null && wid.equals(snap.warehouseOfBox(b));
        }).toList();
        s.avgJobSeconds = done.isEmpty() ? a.defaultJobSeconds : done.stream().mapToInt(j -> j.actualSeconds).average().orElse(a.defaultJobSeconds);
        s.historyDays = (int) done.stream().map(j -> j.startedAt.atZone(TimeModel.ZONE).toLocalDate()).distinct().count();

        List<CrewService.Member> members = crew.crew(wid);
        s.workers = members.size();
        double usable = effective * a.utilization;
        double sumHard = 0, sumNormal = 0;
        int withHistory = 0;
        double[] hard = new double[members.size()], normal = new double[members.size()];
        boolean[] known = new boolean[members.size()];
        for (int i = 0; i < members.size(); i++) {
            Long workerId = members.get(i).workerId;
            Map<LocalDate, Long> perDay = done.stream().filter(j -> workerId.equals(j.workerId))
                    .collect(java.util.stream.Collectors.groupingBy(j -> j.startedAt.atZone(TimeModel.ZONE).toLocalDate(), java.util.stream.Collectors.counting()));
            if (perDay.size() >= 3) {
                List<Long> counts = perDay.values().stream().sorted().toList();
                hard[i] = counts.get(Math.max(0, (int) Math.ceil(counts.size() * 0.9) - 1));
                normal[i] = counts.stream().mapToLong(Long::longValue).average().orElse(0);
                known[i] = true;
                sumHard += hard[i]; sumNormal += normal[i]; withHistory++;
            }
        }
        double avgHard = withHistory > 0 ? sumHard / withHistory : 0;
        double avgNormal = withHistory > 0 ? sumNormal / withHistory : 0;
        s.historyDays = withHistory > 0 ? s.historyDays : 0;
        double capacity = 0, usual = 0;
        for (int i = 0; i < members.size(); i++) {
            double h = known[i] ? hard[i] : avgHard, n = known[i] ? normal[i] : avgNormal;
            if (withHistory == 0) {
                h = Math.floor(usable / (s.avgJobSeconds * members.get(i).pace + a.gapSeconds)) / Math.max(0.01, shiftFractions);
                n = 0;
            }
            capacity += h * shiftFractions;
            usual += n * shiftFractions;
        }
        s.crewJobs = (int) Math.round(capacity);
        s.baselineJobs = (int) Math.round(usual);
        s.spareJobs = Math.max(0, s.crewJobs - s.baselineJobs);
        double partTimerDay = withHistory > 0 ? avgHard : Math.floor(usable / (s.avgJobSeconds * a.partTimerPace + a.gapSeconds)) / Math.max(0.01, shiftFractions);
        s.perPartTimer = (int) Math.floor(partTimerDay * shiftFractions / (withHistory > 0 ? a.partTimerPace : 1.0));
        return s;
    }
}