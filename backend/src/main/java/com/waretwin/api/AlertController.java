package com.waretwin.api;

import com.waretwin.crew.CrewService;
import com.waretwin.crew.Rules;
import com.waretwin.ml.LayoutSnapshot;
import com.waretwin.ml.TimeModel;
import com.waretwin.model.Box;
import com.waretwin.model.Job;
import com.waretwin.repo.JobRepo;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/alerts")
public class AlertController {
    public record Alert(String level, String title, String detail, Long jobId, Long workerId) {}

    private final CrewService crew;
    private final JobRepo jobs;
    private final LayoutSnapshot.Loader loader;

    public AlertController(CrewService crew, JobRepo jobs, LayoutSnapshot.Loader loader) {
        this.crew = crew;
        this.jobs = jobs;
        this.loader = loader;
    }

    @GetMapping
    public List<Alert> list(@RequestParam Long warehouseId) {
        LayoutSnapshot snap = loader.load();
        Instant now = Instant.now();
        DateTimeFormatter hhmm = DateTimeFormatter.ofPattern("HH:mm").withZone(TimeModel.ZONE);
        List<Alert> out = new ArrayList<>();

        for (CrewService.Member m : crew.crew(warehouseId)) {
            if ("ON_BREAK".equals(m.state) || m.drain < Rules.RED_ABOVE) continue;
            boolean worn = m.drain >= Rules.TOO_TIRED;
            out.add(new Alert(worn ? "bad" : "warn", m.name + " is very tired",
                    "Drain meter is " + m.drain + ". A break would help. New jobs are not given to anyone at " + Rules.TOO_TIRED + " or more.",
                    null, m.workerId));
        }

        for (Job j : jobs.findAll()) {
            if ("DONE".equals(j.status) || Boolean.TRUE.equals(j.sample)) continue;
            Box box = snap.boxes.get(j.boxId);
            if (box == null || !warehouseId.equals(snap.warehouseOfBox(box))) continue;
            String who = j.workerId == null || snap.workers.get(j.workerId) == null ? null : snap.workers.get(j.workerId).name;

            if (j.dueAt != null && now.isAfter(j.dueAt)) {
                long late = Duration.between(j.dueAt, now).toMinutes();
                out.add(new Alert("bad", "Job #" + j.id + " is past its due time",
                        "Due at " + hhmm.format(j.dueAt) + ", " + late + " min ago. " + (who == null ? "Nobody has it yet." : who + " has it."), j.id, j.workerId));
            }
            if ("RUNNING".equals(j.status) && j.startedAt != null && j.expectedSeconds != null && j.expectedSeconds > 0) {
                long elapsed = Duration.between(j.startedAt, now).getSeconds();
                if (elapsed > j.expectedSeconds * 1.5 && elapsed - j.expectedSeconds > 60) {
                    out.add(new Alert(elapsed > j.expectedSeconds * 2 ? "bad" : "warn", "Job #" + j.id + " is taking longer than expected",
                            (who == null ? "A worker" : who) + " has been on it for " + mmss(elapsed) + ". Expected " + mmss(j.expectedSeconds) + ".", j.id, j.workerId));
                }
            }
            if ("WAITING".equals(j.status) && j.workerId == null && j.createdAt != null) {
                String p = j.priority == null ? "NORMAL" : j.priority;
                int limit = "URGENT".equals(p) ? Rules.URGENT_WAIT_SECONDS : "LOW".equals(p) ? Rules.LOW_WAIT_SECONDS : Rules.NORMAL_WAIT_SECONDS;
                long waited = Duration.between(j.createdAt, now).getSeconds();
                if (waited > limit) {
                    out.add(new Alert("warn", "Job #" + j.id + " has no worker yet",
                            p.charAt(0) + p.substring(1).toLowerCase() + " job, waiting " + mmss(waited) + ". Open the Jobs screen and use Suggest worker.", j.id, null));
                }
            }
        }
        out.sort(Comparator.comparing((Alert a) -> !"bad".equals(a.level())));
        return out.size() > 20 ? out.subList(0, 20) : out;
    }

    private static String mmss(long sec) {
        long s = Math.max(0, sec);
        return (s / 60) + ":" + String.format("%02d", s % 60);
    }
}
