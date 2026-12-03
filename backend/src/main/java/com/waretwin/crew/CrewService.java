package com.waretwin.crew;

import com.waretwin.ml.LayoutSnapshot;
import com.waretwin.ml.TimeModel;
import com.waretwin.ml.WarehouseGeometry;
import com.waretwin.model.Box;
import com.waretwin.model.BreakTime;
import com.waretwin.model.Job;
import com.waretwin.model.Worker;
import com.waretwin.repo.BreakTimeRepo;
import com.waretwin.repo.JobRepo;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Objects;
import org.springframework.stereotype.Service;

@Service
public class CrewService {
    public static class Member {
        public Long workerId;
        public String name;
        public int age;
        public String state;
        public String breakSince;
        public String breakType;
        public Long currentJobId;
        public int waitingJobs;
        public double pace;
        public boolean enoughHistory;
        public String type;
        public int drain;
        public String drainLevel;
        public int jobsToday;
        public int fairShare;
        public int overFair;
        public int workToday;
        public int fairWork;
        public int overWork;
        public int loadSeconds;
        public int minJobs;
        public int expectedByNow;
        public String targetState;
        public int shortDays;
        public int idleMinutesToday;
        public boolean review;
        public String reviewNote;
        public Integer availableInSeconds;
    }

    private final JobRepo jobs;
    private final BreakTimeRepo breaks;
    private final LayoutSnapshot.Loader loader;

    public CrewService(JobRepo jobs, BreakTimeRepo breaks, LayoutSnapshot.Loader loader) {
        this.jobs = jobs;
        this.breaks = breaks;
        this.loader = loader;
    }

    public List<Member> crew(Long warehouseId) {
        LayoutSnapshot snap = loader.load();
        Instant now = Instant.now();
        Instant dayStart = LocalDate.now(TimeModel.ZONE).atStartOfDay(TimeModel.ZONE).toInstant();
        Instant since30 = now.minus(30, ChronoUnit.DAYS);

        List<Worker> workers = snap.workers.values().stream()
                .filter(w -> warehouseId.equals(w.warehouseId)).sorted(Comparator.comparing(w -> w.id)).toList();
        List<Job> all = jobs.findAll().stream().filter(j -> j.workerId != null).filter(j -> {
            Box b = snap.boxes.get(j.boxId);
            return b != null && warehouseId.equals(snap.warehouseOfBox(b));
        }).toList();
        List<BreakTime> allBreaks = breaks.findAll();
        WarehouseGeometry geo = snap.geo(warehouseId);

        List<Member> out = new ArrayList<>();
        for (Worker w : workers) {
            List<Job> mine = all.stream().filter(j -> w.id.equals(j.workerId)).toList();
            List<BreakTime> myBreaks = allBreaks.stream().filter(b -> w.id.equals(b.workerId)).toList();
            Member m = new Member();
            m.workerId = w.id; m.name = w.name; m.age = w.age;

            double real = 0, normal = 0; int n = 0;
            for (Job j : mine) {
                if ("DONE".equals(j.status) && j.startedAt != null && !j.startedAt.isBefore(since30)
                        && j.actualSeconds != null && j.actualSeconds >= 10 && j.actualSeconds <= 3600
                        && j.expectedSeconds != null && j.expectedSeconds > 0) {
                    real += j.actualSeconds; normal += j.expectedSeconds; n++;
                }
            }
            m.enoughHistory = n >= Rules.MIN_JOBS_FOR_PACE;
            m.pace = m.enoughHistory ? Math.round(real / normal * 100) / 100.0 : 1.0;
            m.type = !m.enoughHistory ? "Steady" : m.pace < Rules.SPRINTER_BELOW ? "Sprinter" : m.pace > Rules.EASY_ABOVE ? "Easy-pace" : "Steady";

            Job running = mine.stream().filter(j -> "RUNNING".equals(j.status)).findFirst().orElse(null);
            BreakTime open = myBreaks.stream().filter(b -> b.endedAt == null).findFirst().orElse(null);
            m.state = open != null ? "ON_BREAK" : running != null ? "WORKING" : "FREE";
            m.breakType = open == null ? null : open.type;
            m.breakSince = open == null || open.startedAt == null ? null : open.startedAt.toString();
            m.currentJobId = running == null ? null : running.id;
            m.waitingJobs = (int) mine.stream().filter(j -> "WAITING".equals(j.status)).count();
            double queued = 0;
            for (Job j : mine) {
                if ("WAITING".equals(j.status) && j.expectedSeconds != null) queued += j.expectedSeconds * m.pace;
            }
            if (open != null) m.availableInSeconds = null;
            else {
                double left = running == null ? 0 : running.expectedSeconds * m.pace - ChronoUnit.SECONDS.between(running.startedAt, now);
                m.availableInSeconds = (int) Math.max(0, Math.round(Math.max(0, left) + queued));
            }

            List<Job> today = mine.stream()
                    .filter(j -> "DONE".equals(j.status) && j.startedAt != null && j.finishedAt != null && !j.startedAt.isBefore(dayStart))
                    .sorted(Comparator.comparing(j -> j.startedAt)).toList();
            m.jobsToday = today.size();
            double doneStd = today.stream().mapToDouble(j -> j.expectedSeconds == null ? 0 : j.expectedSeconds).sum();
            double openStd = mine.stream().filter(j -> "WAITING".equals(j.status) || "RUNNING".equals(j.status)).mapToDouble(j -> j.expectedSeconds == null ? 0 : j.expectedSeconds).sum();
            m.workToday = (int) Math.round(doneStd / 60);
            m.loadSeconds = (int) Math.round(doneStd + openStd);
            m.drain = drain(today, myBreaks, dayStart, running != null, open != null, now, snap, geo);
            m.drainLevel = m.drain < Rules.GREEN_BELOW ? "GREEN" : m.drain <= Rules.RED_ABOVE ? "AMBER" : "RED";
            out.add(m);
        }
        applyMinimum(out, all, dayStart, now, allBreaks, snap, geo);
        int total = out.stream().mapToInt(x -> x.jobsToday).sum();
        int fair = out.isEmpty() ? 0 : (int) Math.round(total / (double) out.size());
        int fairW = out.isEmpty() ? 0 : (int) Math.round(out.stream().mapToInt(x -> x.workToday).sum() / (double) out.size());
        for (Member m : out) { m.fairShare = fair; m.overFair = m.jobsToday - fair; m.fairWork = fairW; m.overWork = m.workToday - fairW; }
        return out;
    }

    private void applyMinimum(List<Member> out, List<Job> all, Instant dayStart, Instant now, List<BreakTime> allBreaks,
                              LayoutSnapshot snap, WarehouseGeometry geo) {
        Instant since14 = dayStart.minus(14, ChronoUnit.DAYS);
        Map<Long, Map<LocalDate, Integer>> perDay = new HashMap<>();
        for (Job j : all) {
            if (!"DONE".equals(j.status) || j.startedAt == null || j.startedAt.isBefore(since14) || !j.startedAt.isBefore(dayStart)) continue;
            LocalDate d = j.startedAt.atZone(TimeModel.ZONE).toLocalDate();
            perDay.computeIfAbsent(j.workerId, k -> new HashMap<>()).merge(d, 1, Integer::sum);
        }
        List<Double> typical = new ArrayList<>();
        for (Member m : out) {
            Map<LocalDate, Integer> days = perDay.get(m.workerId);
            if (days == null || days.size() < 3) continue;
            typical.add(days.values().stream().mapToInt(Integer::intValue).average().orElse(0));
        }
        typical.sort(null);
        double median = typical.isEmpty() ? 0 : typical.size() % 2 == 1 ? typical.get(typical.size() / 2)
                : (typical.get(typical.size() / 2 - 1) + typical.get(typical.size() / 2)) / 2;
        int relative = (int) Math.round(median * Rules.MIN_SHARE_OF_TEAM);
        double ruleSum = 0; int ruleN = 0;
        for (Job j : all) {
            if (j.startedAt == null || j.startedAt.isBefore(since14)) continue;
            Box b = snap.boxes.get(j.boxId);
            if (b == null) continue;
            ruleSum += TimeModel.rule(geo.floorNumber(b), b.heavy); ruleN++;
        }
        double normalPerJob = ruleN == 0 ? 0 : ruleSum / ruleN;
        double shiftSec = ((Rules.SHIFT_END_HOUR - Rules.SHIFT_START_HOUR) * 60.0 - Rules.TEA_MINUTES - Rules.LUNCH_MINUTES) * 60;
        int floorJobs = normalPerJob <= 0 ? 0 : (int) Math.round(Rules.FLOOR_SHARE_OF_CAPACITY * Rules.BUSY_SHARE * shiftSec / normalPerJob);
        int minJobs = Math.max(relative, floorJobs);
        List<Double> paces = out.stream().filter(m -> m.enoughHistory).map(m -> m.pace).sorted().toList();
        double medPace = paces.isEmpty() ? 1.0 : paces.size() % 2 == 1 ? paces.get(paces.size() / 2)
                : (paces.get(paces.size() / 2 - 1) + paces.get(paces.size() / 2)) / 2;

        ZonedDateTime z = now.atZone(TimeModel.ZONE);
        double shiftMin = (Rules.SHIFT_END_HOUR - Rules.SHIFT_START_HOUR) * 60.0;
        double plannedBreak = Rules.TEA_MINUTES + Rules.LUNCH_MINUTES;
        double elapsed = (z.toLocalTime().toSecondOfDay() / 60.0) - Rules.SHIFT_START_HOUR * 60.0;
        double workable = Math.max(1, shiftMin - plannedBreak);
        for (Member m : out) {
            m.minJobs = minJobs;
            double breakDone = allBreaks.stream().filter(b -> m.workerId.equals(b.workerId) && b.startedAt != null && !b.startedAt.isBefore(dayStart))
                    .mapToDouble(b -> ChronoUnit.MINUTES.between(b.startedAt, b.endedAt == null ? now : b.endedAt)).sum();
            double progress = Math.max(0, Math.min(1, (elapsed - breakDone) / workable));
            m.expectedByNow = (int) Math.round(minJobs * progress);
            if (m.jobsToday >= minJobs && minJobs > 0) m.targetState = "DONE";
            else if (progress < 0.25) m.targetState = "EARLY";
            else m.targetState = m.jobsToday + 2 >= m.expectedByNow ? "ON_TRACK" : "BEHIND";

            Map<LocalDate, Integer> days = perDay.getOrDefault(m.workerId, Map.of());
            m.shortDays = (int) days.values().stream().filter(c -> c < minJobs).count();
            m.idleMinutesToday = idleMinutes(all, m.workerId, dayStart, now);
            boolean slowPace = m.enoughHistory && (m.pace >= medPace * Rules.REVIEW_SLOWER_THAN_TEAM || m.pace >= Rules.REVIEW_ABS_PACE);
            if (minJobs > 0 && m.shortDays >= Rules.REVIEW_AFTER_SHORT_DAYS && slowPace) {
                m.review = true;
                m.reviewNote = "Finished fewer than " + minJobs + " jobs on " + m.shortDays + " of the last 14 days and is slower than normal"
                        + (m.idleMinutesToday >= Rules.IDLE_GAP_MINUTES ? ", with " + m.idleMinutesToday + " idle minutes today" : "")
                        + ". Worth a chat. Check for causes like heavy floors, a long break or a late start first.";
            }
        }
    }

    private int idleMinutes(List<Job> all, Long workerId, Instant dayStart, Instant now) {
        List<Job> mine = all.stream().filter(j -> workerId.equals(j.workerId) && j.startedAt != null && !j.startedAt.isBefore(dayStart))
                .sorted(Comparator.comparing(j -> j.startedAt)).toList();
        long total = 0;
        for (int i = 1; i < mine.size(); i++) {
            Job prev = mine.get(i - 1), cur = mine.get(i);
            if (prev.finishedAt == null) continue;
            if (cur.createdAt != null && cur.createdAt.isAfter(prev.finishedAt)) continue;
            long gap = ChronoUnit.MINUTES.between(prev.finishedAt, cur.startedAt);
            if (gap >= Rules.IDLE_GAP_MINUTES && gap < 120) total += gap;
        }
        return (int) total;
    }

    public Member member(Long warehouseId, Long workerId) {
        return crew(warehouseId).stream().filter(m -> Objects.equals(m.workerId, workerId)).findFirst().orElse(null);
    }

    private int drain(List<Job> today, List<BreakTime> myBreaks, Instant dayStart, boolean running, boolean onBreak,
                      Instant now, LayoutSnapshot snap, WarehouseGeometry geo) {
        double points = 0;
        for (Job j : today) {
            Box box = snap.boxes.get(j.boxId);
            int floor = geo.floorNumber(box);
            double p = Rules.POINTS_PER_JOB * (floor >= 3 ? Rules.FLOOR3_TIMES : floor == 2 ? Rules.FLOOR2_TIMES : 1.0);
            if (box.heavy) p += Rules.HEAVY_EXTRA;
            int walk = j.walkMeters != null ? j.walkMeters : 0;
            if (walk > Rules.LONG_WALK_METERS) p += Rules.LONG_WALK_EXTRA;
            points += p;
        }
        List<BreakTime> todaysBreaks = myBreaks.stream().filter(b -> b.startedAt != null && !b.startedAt.isBefore(dayStart)).toList();
        for (BreakTime b : todaysBreaks) {
            if (b.endedAt == null) continue;
            points -= "LUNCH".equals(b.type) ? Rules.LUNCH_CREDIT : Rules.TEA_CREDIT;
        }
        for (int i = 0; i < today.size(); i++) {
            Instant from = today.get(i).finishedAt;
            Instant to = i + 1 < today.size() ? today.get(i + 1).startedAt : (running || onBreak ? null : now);
            if (to == null || !to.isAfter(from)) continue;
            double minutes = ChronoUnit.SECONDS.between(from, to) / 60.0;
            for (BreakTime b : todaysBreaks) {
                Instant bs = b.startedAt.isAfter(from) ? b.startedAt : from;
                Instant be = (b.endedAt == null ? now : b.endedAt);
                if (be.isAfter(to)) be = to;
                if (be.isAfter(bs)) minutes -= ChronoUnit.SECONDS.between(bs, be) / 60.0;
            }
            points -= Math.min(Math.max(minutes, 0), Rules.REST_GAP_CAP_MINUTES) * Rules.REST_PER_MINUTE;
        }
        return (int) Math.max(0, Math.min(100, Math.round(points)));
    }
}