package com.waretwin.ml;

import com.waretwin.model.Box;
import com.waretwin.model.Job;
import com.waretwin.model.Truck;
import com.waretwin.repo.JobRepo;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
public class TimeModel {
    public static final ZoneId ZONE = ZoneId.of("Asia/Kolkata");
    public static final String[] FEATURES = { "Walking distance", "Floor", "Heavy box", "Time of day" };
    public static final int MIN_JOBS = 60;

    private final JobRepo jobs;
    private final LayoutSnapshot.Loader loader;
    private volatile Forest forest;
    private volatile Map<String, Object> info = new LinkedHashMap<>();

    public TimeModel(JobRepo jobs, LayoutSnapshot.Loader loader) {
        this.jobs = jobs;
        this.loader = loader;
    }

    public static int rule(int floor, boolean heavy) {
        return 170 + 30 * (floor - 1) + (heavy ? 25 : 0);
    }

    public static double hourOf(Instant when) {
        ZonedDateTime z = when.atZone(ZONE);
        return z.getHour() + z.getMinute() / 60.0;
    }

    static double[] features(double walk, int floor, boolean heavy, double hour) {
        return new double[] { walk, floor, heavy ? 1 : 0, hour };
    }

    public boolean ready() { return forest != null; }
    public Map<String, Object> info() { return info; }

    public int predict(double walk, int floor, boolean heavy, double hour) {
        return (int) Math.max(20, Math.round(forest.predict(features(walk, floor, heavy, hour))));
    }

    @EventListener(ApplicationReadyEvent.class)
    public void trainAtStart() {
        new Thread(() -> {
            try { train(); } catch (Exception ignored) {  }
        }).start();
    }

    private record Row(Job job, double[] x, double y) {}

    public synchronized Map<String, Object> train() {
        LayoutSnapshot snap = loader.load();
        List<Row> rows = new ArrayList<>();
        for (Job j : jobs.findAll()) {
            if (!"DONE".equals(j.status) || j.actualSeconds == null || j.startedAt == null) continue;
            if (j.actualSeconds < 10 || j.actualSeconds > 3600) continue;
            Box box = snap.boxes.get(j.boxId);
            Truck truck = snap.trucks.get(j.truckId);
            Long wid = box == null ? null : snap.warehouseOfBox(box);
            if (box == null || truck == null || wid == null) continue;
            WarehouseGeometry g = snap.geo(wid);
            rows.add(new Row(j, features(g.walk(box, truck), g.floorNumber(box), box.heavy, hourOf(j.startedAt)), j.actualSeconds));
        }
        if (rows.size() < MIN_JOBS) {
            throw new IllegalStateException("Need at least " + MIN_JOBS + " finished jobs to learn from. There are " + rows.size() + ".");
        }
        rows.sort(Comparator.comparing(r -> r.job().startedAt));

        int cut = (int) (rows.size() * 0.8);
        List<Row> train = rows.subList(0, cut), test = rows.subList(cut, rows.size());
        Forest check = Forest.train(xs(train), ys(train), 60, 9, 5, 42);
        double mean = test.stream().mapToDouble(Row::y).average().orElse(0);
        double maeModel = 0, maeRule = 0, sse = 0, sst = 0;
        List<Map<String, Object>> examples = new ArrayList<>();
        for (Row r : test) {
            double pm = check.predict(r.x());
            double pr = rule((int) r.x()[1], r.x()[2] == 1);
            maeModel += Math.abs(pm - r.y());
            maeRule += Math.abs(pr - r.y());
            sse += (pm - r.y()) * (pm - r.y());
            sst += (r.y() - mean) * (r.y() - mean);
        }
        maeModel /= test.size();
        maeRule /= test.size();
        for (Row r : test.subList(Math.max(0, test.size() - 12), test.size())) {
            Map<String, Object> e = new LinkedHashMap<>();
            e.put("jobId", r.job().id);
            e.put("actual", (int) r.y());
            e.put("model", (int) Math.round(check.predict(r.x())));
            e.put("rule", rule((int) r.x()[1], r.x()[2] == 1));
            examples.add(e);
        }

        Forest all = Forest.train(xs(rows), ys(rows), 80, 9, 5, 7);
        Map<String, Object> imp = new LinkedHashMap<>();
        for (int i = 0; i < FEATURES.length; i++) imp.put(FEATURES[i], Math.round(all.importance[i] * 1000) / 10.0);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("trainedAt", Instant.now().toString());
        out.put("jobsUsed", rows.size());
        out.put("testJobs", test.size());
        out.put("modelErrorSeconds", Math.round(maeModel * 10) / 10.0);
        out.put("ruleErrorSeconds", Math.round(maeRule * 10) / 10.0);
        out.put("improvementPercent", Math.round((1 - maeModel / maeRule) * 1000) / 10.0);
        out.put("r2", Math.round((1 - sse / sst) * 1000) / 1000.0);
        out.put("importance", imp);
        out.put("examples", examples);
        forest = all;
        info = out;

        List<Job> rescored = new ArrayList<>();
        for (Row r : rows) {
            Job j = r.job();
            j.expectedSeconds = (int) Math.max(20, Math.round(all.predict(r.x())));
            j.predictedBy = "MODEL";
            rescored.add(j);
        }
        jobs.saveAll(rescored);
        return out;
    }

    private static double[][] xs(List<Row> r) { return r.stream().map(Row::x).toArray(double[][]::new); }
    private static double[] ys(List<Row> r) { return r.stream().mapToDouble(Row::y).toArray(); }
}