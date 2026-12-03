package com.waretwin.sim;

import com.waretwin.crew.CrewService;
import com.waretwin.crew.Rules;
import com.waretwin.ml.LayoutSnapshot;
import com.waretwin.ml.TimeModel;
import com.waretwin.ml.WarehouseGeometry;
import com.waretwin.model.Box;
import com.waretwin.model.Job;
import com.waretwin.model.Shelf;
import com.waretwin.model.Truck;
import com.waretwin.plan.Assumptions;
import com.waretwin.repo.JobRepo;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.TreeSet;
import org.springframework.stereotype.Service;

@Service
public class DaySimulator {
    public static class Request {
        public Long warehouseId;
        public Integer plannedJobs;
        public Extra extra;
        public List<Long> absent;
        public Integer tempWorkers;
        public TruckIssue truckIssue;
        public List<LateStart> late;
        public Integer earlierHours;
        public Extra extra2;
        public String moveClient;
        public List<Long> urgentTo;
        public Integer slowPercent;
        public List<Fixed> fixed;
    }
    public static class TruckIssue {
        public Long truckId;
        public String mode;
        public Integer hour;
    }
    public static class LateStart {
        public Long workerId;
        public Integer hour;
    }
    public static class Fixed {
        public Long boxId;
        public Long truckId;
        public Double hour;
        public String priority;
    }
    public static class Extra {
        public Integer jobs;
        public Integer hour;
        public String shelf;
        public String client;
        public Long truckId;
    }

    private static class SimJob {
        double arrive;
        String priority;
        int rank;
        String truckArea, shelfArea;
        double base, noise;
        double points;
        boolean hard;
        Long boxId, truckId, workerId;
        double start = -1, finish = -1;
    }

    private static class SimWorker {
        Long id; String name; double pace; int group;
        double drain, busyUntil, lastWorkEnd, breakEnd, freeSince, availFrom;
        int job = -1, done, hard;
        double std;
        boolean onBreak, teaDone, lunchDone;
        double breakCredit;
    }

    private static final double DT = 5;

    private final JobRepo jobs;
    private final LayoutSnapshot.Loader loader;
    private final CrewService crew;
    private final TimeModel model;

    public DaySimulator(JobRepo jobs, LayoutSnapshot.Loader loader, CrewService crew, TimeModel model) {
        this.jobs = jobs;
        this.loader = loader;
        this.crew = crew;
        this.model = model;
    }

    public Map<String, Object> run(Request r) {
        if (r.warehouseId == null) throw new IllegalArgumentException("Choose a warehouse.");
        Long wid = r.warehouseId;
        LayoutSnapshot snap = loader.load();
        Assumptions a = new Assumptions();
        List<Box> boxes = snap.boxes.values().stream().filter(b -> wid.equals(snap.warehouseOfBox(b))).sorted(Comparator.comparing(b -> b.id)).toList();
        List<Truck> trucks = snap.trucks.values().stream().filter(t -> wid.equals(t.warehouseId)).sorted(Comparator.comparing(t -> t.id)).toList();
        List<CrewService.Member> members = new ArrayList<>(crew.crew(wid));
        if (r.absent != null) members.removeIf(m -> r.absent.contains(m.workerId));
        int temps = r.tempWorkers == null ? 0 : Math.max(0, Math.min(20, r.tempWorkers));
        for (int i = 1; i <= temps; i++) {
            CrewService.Member m = new CrewService.Member();
            m.workerId = -(long) i;
            m.name = "Temp " + i;
            m.pace = 1.0;
            members.add(m);
        }
        double slow = 1 + Math.max(0, Math.min(100, r.slowPercent == null ? 0 : r.slowPercent)) / 100.0;
        if (boxes.isEmpty() || trucks.isEmpty()) {
            throw new IllegalArgumentException("The warehouse needs at least one box and one truck.");
        }
        if (members.isEmpty()) {
            throw new IllegalArgumentException("Nobody is left to work. Take fewer people off, or add temporary workers.");
        }
        WarehouseGeometry geo = snap.geo(wid);

        Instant since = Instant.now().minus(30, ChronoUnit.DAYS);
        List<Job> done = jobs.findAll().stream().filter(j -> "DONE".equals(j.status) && j.startedAt != null && !j.startedAt.isBefore(since)).filter(j -> {
            Box b = snap.boxes.get(j.boxId);
            return b != null && wid.equals(snap.warehouseOfBox(b));
        }).toList();
        long activeDays = done.stream().map(j -> j.startedAt.atZone(TimeModel.ZONE).toLocalDate()).distinct().count();
        int usual = activeDays == 0 ? 0 : (int) Math.round(done.size() / (double) activeDays);
        int planned = r.plannedJobs != null ? r.plannedJobs : Math.max(20, usual);
        if (planned < 0 || planned > 5000) throw new IllegalArgumentException("Planned jobs must be between 0 and 5000.");
        int extraJobs = r.extra == null || r.extra.jobs == null ? 0 : r.extra.jobs;
        if (extraJobs < 0 || extraJobs > 5000) throw new IllegalArgumentException("Extra jobs must be between 0 and 5000.");

        double startSec = a.shiftStartHour * 3600.0, endSec = a.shiftEndHour * 3600.0;
        Random rnd = new Random(wid * 7919L + planned * 31L + extraJobs * 17L + (r.extra == null || r.extra.hour == null ? 0 : r.extra.hour));
        Truck issue = r.truckIssue == null || r.truckIssue.truckId == null ? null : snap.trucks.get(r.truckIssue.truckId);
        boolean truckOut = issue != null && "OUT".equalsIgnoreCase(r.truckIssue.mode) && trucks.size() > 1;
        List<Truck> usable = truckOut ? trucks.stream().filter(t -> !t.id.equals(issue.id)).toList() : trucks;
        int[] swapped = {0};
        java.util.function.UnaryOperator<Truck> adj = t -> (truckOut && t.id.equals(issue.id)) ? usable.get(swapped[0]++ % usable.size()) : t;
        List<SimJob> list = new ArrayList<>();
        boolean fromOrders = r.fixed != null && !r.fixed.isEmpty();
        if (fromOrders) {
            for (Fixed f : r.fixed) {
                Box b = f.boxId == null ? null : snap.boxes.get(f.boxId);
                if (b == null || !wid.equals(snap.warehouseOfBox(b))) continue;
                Truck t = f.truckId == null ? null : snap.trucks.get(f.truckId);
                if (t == null) t = trucks.get(rnd.nextInt(trucks.size()));
                t = adj.apply(t);
                double at = Math.max(startSec, Math.min(endSec - 600, (f.hour == null ? a.shiftStartHour : f.hour) * 3600.0));
                SimJob sj = makeJob(rnd, b, t, at, snap, geo);
                if (f.priority != null) {
                    sj.priority = f.priority;
                    sj.rank = f.priority.equals("URGENT") ? 0 : f.priority.equals("NORMAL") ? 1 : 2;
                }
                list.add(sj);
            }
            planned = list.size();
        } else {
            for (int i = 0; i < planned; i++) {
                list.add(makeJob(rnd, boxes.get(rnd.nextInt(boxes.size())), adj.apply(trucks.get(rnd.nextInt(trucks.size()))),
                        startSec + rnd.nextDouble() * (endSec - startSec - 1200), snap, geo));
            }
        }
        int earlier = r.earlierHours == null ? 0 : Math.max(0, Math.min(4, r.earlierHours));
        if (earlier > 0) for (SimJob j : list) j.arrive = Math.max(startSec, j.arrive - earlier * 3600.0);
        extraJobs = addExtra(r.extra, boxes, trucks, adj, rnd, snap, geo, list);
        int rush2 = addExtra(r.extra2, boxes, trucks, adj, rnd, snap, geo, list);
        if (issue != null && !truckOut && r.truckIssue.mode != null && "LATE".equalsIgnoreCase(r.truckIssue.mode)) {
            double arriveAt = Math.max(startSec, (r.truckIssue.hour == null ? 11 : r.truckIssue.hour) * 3600.0);
            for (SimJob j : list) if (issue.id.equals(j.truckId)) j.arrive = Math.max(j.arrive, arriveAt);
        }
        int moved = 0;
        double movedMinutes = 0;
        if (r.moveClient != null && !r.moveClient.isBlank()) {
            java.util.Iterator<SimJob> it = list.iterator();
            while (it.hasNext()) {
                SimJob j = it.next();
                Box b = j.boxId == null ? null : snap.boxes.get(j.boxId);
                if (b != null && r.moveClient.equalsIgnoreCase(b.client)) { moved++; movedMinutes += j.base / 60.0; it.remove(); }
            }
        }
        list.sort(Comparator.comparingDouble((SimJob j) -> j.arrive));

        Map<Long, Double> lateStart = new java.util.HashMap<>();
        if (r.late != null) for (LateStart l : r.late) if (l != null && l.workerId != null && l.hour != null) lateStart.put(l.workerId, l.hour * 3600.0);
        java.util.Set<Long> urgentTo = r.urgentTo == null ? java.util.Set.of() : new java.util.HashSet<>(r.urgentTo);
        Map<String, Object> smart = play(list, members, true, startSec, endSec, slow, lateStart, urgentTo);
        Map<String, Object> old = play(list, members, false, startSec, endSec, slow, lateStart, urgentTo);

        int lastHour = (int) Math.max(Math.max(((Number) smart.get("lastHour")).intValue(), ((Number) old.get("lastHour")).intValue()), a.shiftEndHour - 1);
        List<Integer> hours = new ArrayList<>();
        for (int h = a.shiftStartHour; h <= lastHour; h++) hours.add(h);
        for (Map<String, Object> m : List.of(smart, old)) trim(m, hours.size());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("workers", members.size());
        List<Map<String, Object>> crewOut = new ArrayList<>();
        for (CrewService.Member m : members) crewOut.add(Map.of("id", m.workerId, "name", m.name, "temp", m.workerId < 0));
        out.put("crew", crewOut);
        out.put("absentCount", r.absent == null ? 0 : r.absent.size());
        out.put("tempWorkers", temps);
        out.put("slowPercent", Math.round((slow - 1) * 100));
        out.put("shiftStart", a.shiftStartHour);
        out.put("shiftEnd", a.shiftEndHour);
        out.put("plannedJobs", planned);
        out.put("rushTwoJobs", rush2);
        out.put("movedJobs", moved);
        out.put("movedMinutes", Math.round(movedMinutes));
        out.put("fromOrders", fromOrders);
        out.put("extraJobs", extraJobs);
        out.put("usualJobs", usual);
        out.put("totalJobs", list.size());
        out.put("hours", hours);
        out.put("shiftEndHour", a.shiftEndHour);
        out.put("smart", smart);
        out.put("old", old);
        return out;
    }

    private int addExtra(Extra ex, List<Box> boxes, List<Truck> trucks, java.util.function.UnaryOperator<Truck> adj, Random rnd,
                         LayoutSnapshot snap, WarehouseGeometry geo, List<SimJob> list) {
        if (ex == null || ex.jobs == null || ex.jobs <= 0) return 0;
        if (ex.jobs > 5000) throw new IllegalArgumentException("Extra jobs must be between 0 and 5000.");
        int hour = ex.hour == null ? 11 : Math.max(0, Math.min(23, ex.hour));
        List<Box> pool = boxes;
        if (ex.client != null && !ex.client.isBlank()) {
            List<Box> theirs = boxes.stream().filter(b -> ex.client.equalsIgnoreCase(b.client)).toList();
            if (!theirs.isEmpty()) pool = theirs;
        }
        if (ex.shelf != null && !ex.shelf.isBlank()) {
            List<Box> onShelf = boxes.stream().filter(b -> { Shelf sh = snap.shelves.get(b.shelfId); return sh != null && sh.name.equalsIgnoreCase(ex.shelf); }).toList();
            if (!onShelf.isEmpty()) pool = onShelf;
        }
        Truck fixed = ex.truckId == null ? null : snap.trucks.get(ex.truckId);
        List<Box> drawn = new ArrayList<>(pool);
        java.util.Collections.shuffle(drawn, rnd);
        for (int i = 0; i < ex.jobs; i++) {
            Truck t = fixed != null ? adj.apply(fixed) : adj.apply(trucks.get(rnd.nextInt(trucks.size())));
            list.add(makeJob(rnd, drawn.get(i % drawn.size()), t, hour * 3600.0 + rnd.nextDouble() * 3600, snap, geo));
        }
        return ex.jobs;
    }

    private SimJob makeJob(Random rnd, Box box, Truck truck, double arrive, LayoutSnapshot snap, WarehouseGeometry geo) {
        SimJob j = new SimJob();
        j.arrive = arrive;
        j.boxId = box.id;
        j.truckId = truck.id;
        double p = rnd.nextDouble();
        j.priority = p < 0.15 ? "URGENT" : p < 0.85 ? "NORMAL" : "LOW";
        j.rank = j.priority.equals("URGENT") ? 0 : j.priority.equals("NORMAL") ? 1 : 2;
        int floor = geo.floorNumber(box);
        double walk = geo.walk(box, truck);
        j.base = model.ready() ? model.predict(walk, floor, box.heavy, arrive / 3600.0) : TimeModel.rule(floor, box.heavy);
        j.noise = Math.exp(rnd.nextGaussian() * 0.09);
        double pts = Rules.POINTS_PER_JOB * (floor >= 3 ? Rules.FLOOR3_TIMES : floor == 2 ? Rules.FLOOR2_TIMES : 1.0);
        if (box.heavy) pts += Rules.HEAVY_EXTRA;
        if (walk > Rules.LONG_WALK_METERS) pts += Rules.LONG_WALK_EXTRA;
        j.points = pts;
        j.hard = floor >= 3 || box.heavy;
        Shelf s = snap.shelves.get(box.shelfId);
        j.truckArea = "Loaded at " + truck.name;
        j.shelfArea = "Picked from shelf " + (s == null ? "?" : s.name);
        return j;
    }

    private static int deadlineMinutes(String priority) {
        return priority.equals("URGENT") ? Rules.URGENT_DEADLINE_MIN : priority.equals("LOW") ? Rules.LOW_DEADLINE_MIN : Rules.NORMAL_DEADLINE_MIN;
    }

    private Map<String, Object> play(List<SimJob> source, List<CrewService.Member> members, boolean smart, double startSec, double endSec, double slow, Map<Long, Double> lateStart, java.util.Set<Long> urgentTo) {
        List<Map<String, Object>> breakLog = new ArrayList<>();
        List<SimJob> jobsToday = new ArrayList<>();
        for (SimJob s : source) {
            SimJob c = new SimJob();
            c.arrive = s.arrive; c.priority = s.priority; c.rank = s.rank; c.truckArea = s.truckArea; c.shelfArea = s.shelfArea;
            c.base = s.base; c.noise = s.noise; c.points = s.points; c.hard = s.hard;
            c.boxId = s.boxId; c.truckId = s.truckId;
            jobsToday.add(c);
        }
        List<SimWorker> ws = new ArrayList<>();
        for (int i = 0; i < members.size(); i++) {
            SimWorker w = new SimWorker();
            w.id = members.get(i).workerId; w.name = members.get(i).name; w.pace = members.get(i).pace * slow; w.group = i % 2;
            w.freeSince = startSec;
            w.availFrom = Math.max(startSec, lateStart.getOrDefault(w.id, 0.0));
            ws.add(w);
        }

        List<SimJob> queue = new ArrayList<>();
        int next = 0;
        int firstHour = (int) (startSec / 3600);
        List<Integer> queueByHour = new ArrayList<>();
        double t = startSec, cap = startSec + 18 * 3600;
        int running = 0;
        while (t < cap) {
            while (next < jobsToday.size() && jobsToday.get(next).arrive <= t) queue.add(jobsToday.get(next++));

            for (SimWorker w : ws) {
                if (w.job >= 0 && t >= w.busyUntil) {
                    SimJob j = jobsToday.get(w.job);
                    j.finish = w.busyUntil;
                    w.drain = Math.min(100, w.drain + j.points);
                    w.done++; if (j.hard) w.hard++;
                    w.lastWorkEnd = w.busyUntil;
                    w.freeSince = w.busyUntil;
                    w.job = -1; running--;
                }
                if (w.onBreak && t >= w.breakEnd) {
                    w.onBreak = false;
                    w.drain = Math.max(0, w.drain - w.breakCredit);
                    w.freeSince = t;
                }
                if (w.job < 0 && !w.onBreak && t >= w.availFrom) {
                    double shift = w.group * Rules.GROUP_GAP_MINUTES * 60.0;
                    if (!w.teaDone && t >= Rules.TEA_START_HOUR * 3600 + shift) {
                        w.teaDone = true; w.onBreak = true; w.breakEnd = t + Rules.TEA_MINUTES * 60; w.breakCredit = Rules.TEA_CREDIT;
                        breakLog.add(Map.of("workerId", w.id, "start", Math.round(t), "end", Math.round(w.breakEnd), "type", "TEA"));
                    } else if (!w.lunchDone && t >= Rules.LUNCH_START_HOUR * 3600 + shift) {
                        w.lunchDone = true; w.onBreak = true; w.breakEnd = t + Rules.LUNCH_MINUTES * 60; w.breakCredit = Rules.LUNCH_CREDIT;
                        breakLog.add(Map.of("workerId", w.id, "start", Math.round(t), "end", Math.round(w.breakEnd), "type", "LUNCH"));
                    } else if (t - w.freeSince < Rules.REST_GAP_CAP_MINUTES * 60.0) {
                        w.drain = Math.max(0, w.drain - Rules.REST_PER_MINUTE * DT / 60.0);
                    }
                }
            }

            if (!queue.isEmpty()) {
                if (smart) queue.sort(Comparator.comparingInt((SimJob j) -> j.rank).thenComparingDouble(j -> j.arrive));
                List<SimJob> assigned = new ArrayList<>();
                for (SimJob j : queue) {
                    final double nowT = t;
                    List<SimWorker> free = ws.stream().filter(w -> w.job < 0 && !w.onBreak && nowT >= w.availFrom).toList();
                    if (free.isEmpty()) break;
                    SimWorker pick = smart ? chooseSmart(j, free, urgentTo) : free.get(0);
                    double fatigue = 1 + Rules.FATIGUE_PER_POINT * Math.max(0, pick.drain - Rules.FATIGUE_FROM);
                    j.start = t;
                    j.workerId = pick.id;
                    pick.std += j.base;
                    pick.busyUntil = t + Math.max(DT, j.base * pick.pace * fatigue * j.noise);
                    pick.job = jobsToday.indexOf(j);
                    running++;
                    assigned.add(j);
                }
                queue.removeAll(assigned);
            }

            if (t % 3600 == 0) queueByHour.add(queue.size());
            if (t >= endSec && queue.isEmpty() && running == 0 && next >= jobsToday.size()) break;
            t += DT;
        }

        double finish = jobsToday.stream().mapToDouble(j -> j.finish).max().orElse(endSec);
        int late = 0;
        double waitSum = 0, urgentWait = 0; int urgentCount = 0;
        for (SimJob j : jobsToday) {
            if ((j.finish - j.arrive) / 60.0 > deadlineMinutes(j.priority)) late++;
            double wait = Math.max(0, (j.start - j.arrive) / 60.0);
            waitSum += wait;
            if (j.rank == 0) { urgentWait += wait; urgentCount++; }
        }
        double overtime = ws.stream().mapToDouble(w -> Math.max(0, w.lastWorkEnd - endSec) / 3600.0).sum();
        double avgDrain = ws.stream().mapToDouble(w -> w.drain).average().orElse(0);
        long red = ws.stream().filter(w -> w.drain > Rules.RED_ABOVE).count();
        int workGap = (int) Math.round((ws.stream().mapToDouble(w -> w.std).max().orElse(0) - ws.stream().mapToDouble(w -> w.std).min().orElse(0)) / 60.0);
        int hardGap = ws.stream().mapToInt(w -> w.hard).max().orElse(0) - ws.stream().mapToInt(w -> w.hard).min().orElse(0);

        int lastHour = (int) (finish / 3600);
        int cols = Math.max(lastHour, (int) (endSec / 3600) - 1) - firstHour + 1;
        TreeSet<String> areas = new TreeSet<>();
        jobsToday.forEach(j -> { areas.add(j.truckArea); areas.add(j.shelfArea); });
        Map<String, double[]> sum = new LinkedHashMap<>(), cnt = new LinkedHashMap<>();
        for (String ar : areas) { sum.put(ar, new double[Math.max(cols, 1) + 24]); cnt.put(ar, new double[Math.max(cols, 1) + 24]); }
        for (SimJob j : jobsToday) {
            int c = (int) (j.arrive / 3600) - firstHour;
            if (c < 0) continue;
            double wait = Math.max(0, (j.start - j.arrive) / 60.0);
            for (String ar : new String[] { j.truckArea, j.shelfArea }) { sum.get(ar)[c] += wait; cnt.get(ar)[c]++; }
        }
        List<Map<String, Object>> heat = new ArrayList<>();
        boolean[] jam = new boolean[Math.max(cols, 1) + 24];
        for (String ar : areas) {
            double[] vals = new double[Math.max(cols, 1) + 24];
            for (int c = 0; c < vals.length; c++) {
                vals[c] = cnt.get(ar)[c] == 0 ? 0 : Math.round(sum.get(ar)[c] / cnt.get(ar)[c] * 10) / 10.0;
                if (vals[c] >= Rules.JAM_MINUTES) jam[c] = true;
            }
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("area", ar);
            row.put("values", vals);
            heat.add(row);
        }
        int jamHours = 0;
        for (boolean b : jam) if (b) jamHours++;

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("finishHour", Math.round(finish / 36.0) / 100.0);
        out.put("late", late);
        out.put("jamHours", jamHours);
        out.put("overtime", Math.round(overtime * 10) / 10.0);
        out.put("avgDrain", (int) Math.round(avgDrain));
        out.put("red", red);
        out.put("hardGap", hardGap);
        out.put("workGap", workGap);
        out.put("avgWaitMinutes", Math.round(waitSum / Math.max(1, jobsToday.size()) * 10) / 10.0);
        out.put("urgentWaitMinutes", urgentCount == 0 ? 0 : Math.round(urgentWait / urgentCount * 10) / 10.0);
        out.put("queue", queueByHour);
        out.put("heat", heat);
        out.put("lastHour", lastHour);
        List<Map<String, Object>> timeline = new ArrayList<>();
        for (SimJob j : jobsToday) {
            if (j.start < 0 || j.finish < 0 || j.workerId == null) continue;
            Map<String, Object> e = new LinkedHashMap<>();
            e.put("workerId", j.workerId);
            e.put("boxId", j.boxId);
            e.put("truckId", j.truckId);
            e.put("priority", j.priority);
            e.put("arrive", Math.round(j.arrive));
            e.put("start", Math.round(j.start));
            e.put("end", Math.round(j.finish));
            timeline.add(e);
        }
        out.put("timeline", timeline);
        out.put("breaks", breakLog);
        return out;
    }

    private SimWorker chooseSmart(SimJob j, List<SimWorker> free, java.util.Set<Long> urgentTo) {
        if (j.rank == 0 && !urgentTo.isEmpty()) {
            List<SimWorker> preferred = free.stream().filter(w -> urgentTo.contains(w.id)).toList();
            if (!preferred.isEmpty()) free = preferred;
        }
        List<SimWorker> pool = free.stream().filter(w -> w.drain < Rules.TOO_TIRED).toList();
        if (pool.isEmpty()) pool = free;
        if (j.rank == 0) return pool.stream().min(Comparator.comparingDouble((SimWorker w) -> w.pace).thenComparingDouble(w -> w.drain)).get();
        return pool.stream().min(Comparator.comparingDouble((SimWorker w) -> w.std).thenComparingDouble(w -> w.drain)).get();
    }

    @SuppressWarnings("unchecked")
    private void trim(Map<String, Object> m, int cols) {
        for (Map<String, Object> row : (List<Map<String, Object>>) m.get("heat")) {
            double[] v = (double[]) row.get("values");
            row.put("values", java.util.Arrays.copyOf(v, cols));
        }
        List<Integer> q = (List<Integer>) m.get("queue");
        while (q.size() < cols) q.add(0);
        m.put("queue", q.subList(0, cols));
        m.remove("lastHour");
    }
}