package com.waretwin.plan;

import com.waretwin.ml.LayoutSnapshot;
import com.waretwin.ml.TimeModel;
import com.waretwin.model.Box;
import com.waretwin.model.DemandSignal;
import com.waretwin.model.Job;
import com.waretwin.repo.DemandSignalRepo;
import com.waretwin.repo.JobRepo;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class DemandService {
    public static final int DAYS = 14;
    private static final String GENERAL = "General";

    private final JobRepo jobs;
    private final DemandSignalRepo signals;
    private final LayoutSnapshot.Loader loader;

    public DemandService(JobRepo jobs, DemandSignalRepo signals, LayoutSnapshot.Loader loader) {
        this.jobs = jobs;
        this.signals = signals;
        this.loader = loader;
    }

    private static String cat(Box b) { return b == null || b.category == null || b.category.isBlank() ? GENERAL : b.category.trim(); }

    private static int workingDays(LocalDate from, LocalDate to) {
        int n = 0;
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) if (d.getDayOfWeek().getValue() != 7) n++;
        return n;
    }

    public Map<String, Object> forecast(Long wid) {
        LayoutSnapshot snap = loader.load();
        LocalDate today = LocalDate.now(TimeModel.ZONE);
        LocalDate from = today.plusDays(1), to = today.plusDays(DAYS);
        int windowDays = workingDays(from, to);

        Instant since = Instant.now().minus(30, ChronoUnit.DAYS);
        List<Job> done = jobs.findAll().stream().filter(j -> "DONE".equals(j.status) && j.startedAt != null && !j.startedAt.isBefore(since)).filter(j -> {
            Box b = snap.boxes.get(j.boxId);
            return b != null && wid.equals(snap.warehouseOfBox(b));
        }).toList();
        List<LocalDate> activeDays = done.stream().map(j -> j.startedAt.atZone(TimeModel.ZONE).toLocalDate()).distinct().sorted().toList();
        int active = activeDays.size();

        TreeSet<String> cats = new TreeSet<>();
        snap.boxes.values().stream().filter(b -> wid.equals(snap.warehouseOfBox(b))).forEach(b -> cats.add(cat(b)));
        if (cats.isEmpty()) cats.add(GENERAL);
        Map<String, Long> perCat = done.stream().collect(Collectors.groupingBy(j -> cat(snap.boxes.get(j.boxId)), Collectors.counting()));

        LocalDate weekAgo = today.minusDays(7);
        long recentJobs = done.stream().filter(j -> j.startedAt.atZone(TimeModel.ZONE).toLocalDate().isAfter(weekAgo)).count();
        long recentDays = activeDays.stream().filter(d -> d.isAfter(weekAgo)).count();
        long earlierJobs = done.size() - recentJobs;
        long earlierDays = active - recentDays;
        double trendPct = 0;
        if (recentDays >= 3 && earlierDays >= 5 && earlierJobs > 0) {
            trendPct = ((recentJobs / (double) recentDays) / (earlierJobs / (double) earlierDays) - 1) * 100;
        }
        boolean trendOn = trendPct >= 10;

        List<DemandSignal> all = signals.findByWarehouseIdOrderByStartDateAsc(wid);
        List<Map<String, Object>> cards = new ArrayList<>();
        for (String c : cats) {
            double perDay = active == 0 ? 0 : perCat.getOrDefault(c, 0L) / (double) active;
            double low = 0, high = 0, bestHigh = -1;
            String reason = "No unusual signal", conf = "HIGH";
            LocalDate peak = from;
            for (DemandSignal s : all) {
                boolean matches = s.category == null || s.category.isBlank() || s.category.trim().equalsIgnoreCase(c);
                if (!matches || s.startDate == null || s.endDate == null) continue;
                LocalDate a = s.startDate.isAfter(from) ? s.startDate : from, z = s.endDate.isBefore(to) ? s.endDate : to;
                if (z.isBefore(a)) continue;
                int n = workingDays(a, z);
                double l = perDay * n * s.liftLow / 100.0, h = perDay * n * s.liftHigh / 100.0;
                low += l; high += h;
                if (h > bestHigh) { bestHigh = h; reason = s.title; conf = s.confidence == null ? "MEDIUM" : s.confidence; peak = a; }
            }
            if (trendOn) {
                double l = perDay * windowDays * (trendPct * 0.5) / 100.0, h = perDay * windowDays * trendPct / 100.0;
                low += l; high += h;
                if (h > bestHigh) { reason = "Recent orders are up " + Math.round(trendPct) + "% on the weeks before"; conf = "MEDIUM"; peak = from; }
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("category", c);
            m.put("normalPerDay", Math.round(perDay * 10) / 10.0);
            m.put("normalTotal", (int) Math.round(perDay * windowDays));
            m.put("extraLow", (int) Math.round(low));
            m.put("extraHigh", (int) Math.round(high));
            m.put("confidence", conf);
            m.put("reason", reason);
            m.put("peakDate", peak.toString());
            cards.add(m);
        }
        cards.sort(Comparator.comparingInt((Map<String, Object> m) -> (Integer) m.get("extraHigh")).reversed());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("from", from.toString());
        out.put("to", to.toString());
        out.put("workingDays", windowDays);
        out.put("historyDays", active);
        out.put("categories", cards);
        Map<String, Object> trend = new LinkedHashMap<>();
        trend.put("on", trendOn);
        trend.put("percent", Math.round(trendPct));
        trend.put("recentJobs", recentJobs);
        out.put("trend", trend);
        return out;
    }
}