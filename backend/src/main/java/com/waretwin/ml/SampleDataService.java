package com.waretwin.ml;

import com.waretwin.model.Box;
import com.waretwin.model.BreakTime;
import com.waretwin.model.Job;
import com.waretwin.model.Truck;
import com.waretwin.model.Worker;
import com.waretwin.repo.BreakTimeRepo;
import com.waretwin.repo.JobRepo;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Random;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SampleDataService {
    private static final double[] PACE = { 0.84, 0.92, 1.0, 1.07, 1.18, 0.9, 1.12, 0.97, 1.03, 0.88, 1.22, 0.95, 1.1, 0.86, 1.0 };

    private final JobRepo jobs;
    private final LayoutSnapshot.Loader loader;
    private final BreakTimeRepo breaks;

    public SampleDataService(JobRepo jobs, LayoutSnapshot.Loader loader, BreakTimeRepo breaks) {
        this.jobs = jobs;
        this.loader = loader;
        this.breaks = breaks;
    }

    public List<Job> sampleJobsOf(Long warehouseId, LayoutSnapshot snap) {
        return jobs.findAll().stream()
                .filter(j -> Boolean.TRUE.equals(j.sample))
                .filter(j -> { Box b = snap.boxes.get(j.boxId); return b != null && warehouseId.equals(snap.warehouseOfBox(b)); })
                .toList();
    }

    @Transactional
    public int delete(Long warehouseId) {
        LayoutSnapshot snap = loader.load();
        List<Job> old = sampleJobsOf(warehouseId, snap);
        jobs.deleteAllInBatch(old);
        List<BreakTime> oldBreaks = breaks.findAll().stream()
                .filter(b -> Boolean.TRUE.equals(b.sample))
                .filter(b -> { Worker w = snap.workers.get(b.workerId); return w != null && warehouseId.equals(w.warehouseId); }).toList();
        breaks.deleteAllInBatch(oldBreaks);
        return old.size();
    }

    @Transactional
    public int generate(Long warehouseId, int days) {
        LayoutSnapshot snap = loader.load();
        List<Box> boxes = snap.boxes.values().stream().filter(b -> warehouseId.equals(snap.warehouseOfBox(b))).toList();
        List<Truck> trucks = snap.trucks.values().stream().filter(t -> warehouseId.equals(t.warehouseId)).sorted(Comparator.comparing(t -> t.id)).toList();
        List<Worker> workers = snap.workers.values().stream().filter(w -> warehouseId.equals(w.warehouseId)).sorted(Comparator.comparing(w -> w.id)).toList();
        if (boxes.isEmpty() || trucks.isEmpty() || workers.isEmpty()) {
            throw new IllegalStateException("The warehouse needs at least one box, one truck and one worker.");
        }
        delete(warehouseId);
        WarehouseGeometry geo = snap.geo(warehouseId);
        Random rnd = new Random(warehouseId * 31 + days);
        LocalDate today = LocalDate.now(TimeModel.ZONE);
        List<Job> made = new ArrayList<>();

        Instant nowTime = Instant.now();
        List<BreakTime> madeBreaks = new ArrayList<>();
        for (int back = days; back >= 1; back--) {
            LocalDate day = today.minusDays(back);
            if (day.getDayOfWeek().getValue() == 7) continue;
            double busy = day.getDayOfWeek().getValue() == 1 ? 1.15 : day.getDayOfWeek().getValue() == 6 ? 0.8 : 1.0;
            for (int wi = 0; wi < workers.size(); wi++) {
                Worker w = workers.get(wi);
                double pace = PACE[wi % PACE.length] * (1 + rnd.nextGaussian() * 0.03);
                Instant cursor = day.atTime(6, 0).atZone(TimeModel.ZONE).toInstant().plusSeconds(rnd.nextInt(600));
                Instant end = day.atTime(14, 0).atZone(TimeModel.ZONE).toInstant();
                if (end.isAfter(nowTime)) end = nowTime;
                boolean teaTaken = false;
                boolean lunched = false;
                int target = (int) Math.round((26 + rnd.nextInt(9)) * busy);
                for (int k = 0; k < target && cursor.isBefore(end); k++) {
                    double hour = TimeModel.hourOf(cursor);
                    if (!teaTaken && hour >= 10.0) {
                        teaTaken = true;
                        Instant to = cursor.plus(12, ChronoUnit.MINUTES);
                        if (back == 0 && !to.isAfter(nowTime)) madeBreaks.add(sampleBreak(w, "TEA", cursor, to));
                        cursor = to; hour = TimeModel.hourOf(cursor);
                    }
                    if (!lunched && hour >= 12.5) {
                        Instant to = cursor.plus(45, ChronoUnit.MINUTES);
                        if (back == 0 && !to.isAfter(nowTime)) madeBreaks.add(sampleBreak(w, "LUNCH", cursor, to));
                        cursor = to; lunched = true; hour = TimeModel.hourOf(cursor);
                    }
                    if (!cursor.isBefore(end)) break;
                    Box box = boxes.get(rnd.nextInt(boxes.size()));
                    Truck truck = trucks.get(rnd.nextInt(trucks.size()));
                    double walk = geo.walk(box, truck);
                    int floor = geo.floorNumber(box);

                    double base = 120 + walk / 1.25 + 28 * (floor - 1) + (box.heavy ? 25 : 0);
                    double hourFactor = hour < 7 ? 1.12 : hour >= 13 ? 1.10 : 1.0;
                    int seconds = (int) Math.max(60, Math.round(base * hourFactor * pace * Math.exp(rnd.nextGaussian() * 0.09)));

                    Job j = new Job();
                    j.boxId = box.id; j.truckId = truck.id; j.workerId = w.id;
                    double r = rnd.nextDouble();
                    j.priority = r < 0.15 ? "URGENT" : r < 0.85 ? "NORMAL" : "LOW";
                    j.status = "DONE";
                    j.createdAt = cursor.minusSeconds(120 + rnd.nextInt(1200));
                    j.startedAt = cursor;
                    j.finishedAt = cursor.plusSeconds(seconds);
                    j.actualSeconds = seconds;
                    j.expectedSeconds = TimeModel.rule(floor, box.heavy);
                    j.walkMeters = (int) Math.round(walk);
                    j.predictedBy = "RULE";
                    j.sample = true;
                    made.add(j);
                    cursor = j.finishedAt.plusSeconds(15 + rnd.nextInt(75));
                }
            }
        }
        jobs.saveAll(made);
        breaks.saveAll(madeBreaks);
        return made.size();
    }

    private static BreakTime sampleBreak(Worker w, String type, Instant from, Instant to) {
        BreakTime b = new BreakTime();
        b.workerId = w.id; b.type = type; b.startedAt = from; b.endedAt = to; b.sample = true;
        return b;
    }
}
