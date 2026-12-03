package com.waretwin.crew;

import com.waretwin.crew.CrewService.Member;
import com.waretwin.ml.LayoutSnapshot;
import com.waretwin.model.Box;
import com.waretwin.model.Job;
import com.waretwin.repo.JobRepo;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class Assigner {
    public static class Candidate {
        public Long workerId;
        public String name;
        public double pace;
        public int drain;
        public String drainLevel;
        public String state;
        public Integer availableInSeconds;
        public int waitingJobs;
        public int loadSeconds;
        public boolean eligible;
        public boolean selected;
        public String note;
    }

    public static class Suggestion {
        public Long jobId;
        public String priority;
        public String rule;
        public Long chosenWorkerId;
        public String reason;
        public List<Candidate> candidates = new ArrayList<>();
    }

    private final JobRepo jobs;
    private final CrewService crew;
    private final LayoutSnapshot.Loader loader;

    public Assigner(JobRepo jobs, CrewService crew, LayoutSnapshot.Loader loader) {
        this.jobs = jobs;
        this.crew = crew;
        this.loader = loader;
    }

    public Suggestion suggest(Long jobId) {
        Job job = jobs.findById(jobId).orElseThrow(() -> new IllegalArgumentException("That job does not exist."));
        LayoutSnapshot snap = loader.load();
        Box box = snap.boxes.get(job.boxId);
        Long wid = box == null ? null : snap.warehouseOfBox(box);
        if (wid == null) throw new IllegalArgumentException("That job's box is not in a warehouse.");

        String priority = job.priority == null ? "NORMAL" : job.priority;
        int maxWait = switch (priority) { case "URGENT" -> Rules.URGENT_WAIT_SECONDS; case "LOW" -> Rules.LOW_WAIT_SECONDS; default -> Rules.NORMAL_WAIT_SECONDS; };
        int deadlineMin = switch (priority) { case "URGENT" -> Rules.URGENT_DEADLINE_MIN; case "LOW" -> Rules.LOW_DEADLINE_MIN; default -> Rules.NORMAL_DEADLINE_MIN; };

        Suggestion s = new Suggestion();
        s.jobId = jobId;
        s.priority = priority;
        List<Member> members = crew.crew(wid);
        List<Candidate> list = new ArrayList<>();
        for (Member m : members) {
            Candidate c = new Candidate();
            c.workerId = m.workerId; c.name = m.name; c.pace = m.pace; c.drain = m.drain; c.drainLevel = m.drainLevel;
            c.state = m.state; c.availableInSeconds = m.availableInSeconds; c.waitingJobs = m.waitingJobs; c.loadSeconds = m.loadSeconds;
            double mySeconds = (job.expectedSeconds == null ? 120 : job.expectedSeconds) * m.pace;
            if ("ON_BREAK".equals(m.state)) { c.note = "On a break."; }
            else if (m.availableInSeconds > maxWait) { c.note = "Busy for another " + mmss(m.availableInSeconds) + "."; }
            else if ("LOW".equals(priority) && m.availableInSeconds + mySeconds > deadlineMin * 60) { c.note = "Would finish after the deadline."; }
            else { c.eligible = true; c.note = m.availableInSeconds == 0 ? "Free now." : "Free in " + mmss(m.availableInSeconds) + "."; }
            list.add(c);
        }

        List<Candidate> pool = list.stream().filter(c -> c.eligible && c.drain < Rules.TOO_TIRED).toList();
        boolean tiredOnly = false;
        if (pool.isEmpty()) { pool = list.stream().filter(c -> c.eligible).toList(); tiredOnly = !pool.isEmpty(); }
        list.stream().filter(c -> c.eligible && c.drain >= Rules.TOO_TIRED).forEach(c -> c.note += " Very tired (drain " + c.drain + ").");

        if (!priority.equals("URGENT")) {
            List<Candidate> unqueued = pool.stream().filter(c -> c.waitingJobs == 0).toList();
            if (!unqueued.isEmpty()) pool = unqueued;
            list.stream().filter(c -> c.eligible && c.waitingJobs > 0).forEach(c -> c.note += " Already has " + c.waitingJobs + " job" + (c.waitingJobs == 1 ? "" : "s") + " waiting.");
        }

        Candidate pick = null;
        switch (priority) {
            case "URGENT" -> {
                s.rule = "Urgent job: the fastest worker who is free within " + (Rules.URGENT_WAIT_SECONDS / 60) + " minutes.";
                pick = pool.stream().min(Comparator.comparingDouble((Candidate c) -> c.pace).thenComparingInt(c -> c.drain)).orElse(null);
                if (pick != null) s.reason = pick.name + " has the best pace (" + fmt(pick.pace) + ") of the people who are free, so the urgent job is done soonest.";
            }
            default -> {
                s.rule = "Normal and low jobs: the worker with the least work so far today, counted at normal pace, so the work is shared equally.";
                pick = pool.stream().min(Comparator.comparingInt((Candidate c) -> c.loadSeconds).thenComparingInt(c -> c.drain)).orElse(null);
                if (pick != null) s.reason = pick.name + " has the least work so far today (" + (pick.loadSeconds / 60) + " min at normal pace), so this job goes here. Speed does not decide it: the same job counts the same for everyone.";
            }
        }
        if (pick == null) {
            s.reason = "Nobody can take this job right now. Everyone is busy, on a break, or would be too late.";
        } else {
            pick.selected = true;
            s.chosenWorkerId = pick.workerId;
            if (tiredOnly) s.reason += " Everyone available is very tired, so this is the best of a hard choice.";
        }
        list.sort(Comparator.comparing((Candidate c) -> !c.selected).thenComparing(c -> !c.eligible).thenComparingDouble(c -> c.pace));
        s.candidates = list;
        return s;
    }

    private static String mmss(int sec) { return (sec / 60) + ":" + String.format("%02d", sec % 60); }
    private static String fmt(double d) { return String.format("%.2f", d); }
}