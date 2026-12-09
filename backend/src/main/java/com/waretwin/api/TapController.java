package com.waretwin.api;

import com.waretwin.model.Box;
import com.waretwin.model.Job;
import com.waretwin.model.Tap;
import com.waretwin.model.Truck;
import com.waretwin.model.Worker;
import com.waretwin.repo.BoxRepo;
import com.waretwin.repo.JobRepo;
import com.waretwin.repo.ShelfRepo;
import com.waretwin.ml.TimeModel;
import java.util.concurrent.atomic.AtomicBoolean;
import com.waretwin.model.Shelf;
import java.util.ArrayList;
import java.util.List;
import com.waretwin.repo.TapRepo;
import com.waretwin.repo.TruckRepo;
import com.waretwin.repo.WorkerRepo;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/tap")
public class TapController {
    private final JobRepo jobs;
    private final TapRepo taps;
    private final BoxRepo boxes;
    private final TruckRepo trucks;
    private final WorkerRepo workers;
    private final com.waretwin.repo.BreakTimeRepo breaks;
    private final ShelfRepo shelves;
    private final com.waretwin.repo.FloorRepo floors;
    private final TimeModel model;
    private final AtomicBoolean learning = new AtomicBoolean(false);

    public TapController(JobRepo jobs, TapRepo taps, BoxRepo boxes, TruckRepo trucks, WorkerRepo workers, com.waretwin.repo.BreakTimeRepo breaks, ShelfRepo shelves, com.waretwin.repo.FloorRepo floors, TimeModel model) {
        this.floors = floors;
        this.model = model;
        this.breaks = breaks;
        this.shelves = shelves;
        this.jobs = jobs;
        this.taps = taps;
        this.boxes = boxes;
        this.trucks = trucks;
        this.workers = workers;
    }

    public record TapRequest(String nfcCode, Long workerId, Boolean manual) {}

    @PostMapping
    public ResponseEntity<Map<String, Object>> tap(@RequestBody TapRequest body, jakarta.servlet.http.HttpServletRequest http) {
        com.waretwin.model.AppUser me = (com.waretwin.model.AppUser) http.getAttribute("authUser");
        TapRequest req = me != null && "WORKER".equals(me.role) ? new TapRequest(body.nfcCode(), me.workerId, body.manual()) : body;
        if (req.nfcCode() == null || req.workerId() == null) {
            return fail("Missing tap code or worker.");
        }
        Worker worker = workers.findById(req.workerId()).orElse(null);
        if (worker == null) {
            return fail("Unknown worker. Please choose your name again.");
        }
        String code = req.nfcCode().trim().toUpperCase();
        if ((Boolean.TRUE.equals(req.manual()) || code.startsWith("BOXID-")) && !ManualTapController.isOn()) {
            return fail("Tap buttons are turned off by your manager. Touch the sticker with your phone.");
        }
        if (breaks.findFirstByWorkerIdAndEndedAtIsNull(worker.id).isPresent()) {
            return fail("You are on a break. End your break first.");
        }

        Box target = null;
        boolean startsBox = false;
        String notFound = "This sticker is not linked to a box.";
        java.util.regex.Matcher lm = java.util.regex.Pattern.compile("^([A-Z]+)(\\d+)-(\\d+)$").matcher(code);
        if (code.startsWith("BOX-")) {
            startsBox = true;
            target = boxes.findByNfcCode(code).orElse(null);
        } else if (code.startsWith("BOXID-")) {
            startsBox = true;
            try { target = boxes.findById(Long.parseLong(code.substring(6))).orElse(null); } catch (NumberFormatException ignored) {  }
        } else if (lm.matches()) {
            startsBox = true;
            target = atLocation(lm.group(1), Integer.parseInt(lm.group(2)), Integer.parseInt(lm.group(3)));
            notFound = "Nothing is stored at " + code + ".";
        }
        if (startsBox) {
            if (target == null) {
                return fail(notFound);
            }
            Job active = jobs.findFirstByWorkerIdAndStatusOrderByIdAsc(worker.id, "RUNNING").orElse(null);
            if (active != null) {
                return ok("You already have a job running. Take the box to the truck and tap it.", active, code, false);
            }
            Job job = jobs.findFirstByBoxIdAndStatusOrderByIdAsc(target.id, "WAITING").orElse(null);
            if (job == null) {
                return fail("There is no waiting job for " + target.label + ".");
            }
            if (job.workerId != null && !job.workerId.equals(worker.id)) {
                Worker owner = workers.findById(job.workerId).orElse(null);
                return fail("This job is given to " + (owner == null ? "someone else" : owner.name) + ".");
            }
            job.workerId = worker.id;
            job.status = "RUNNING";
            job.startedAt = Instant.now();
            jobs.save(job);
            return ok("Job started. Take " + target.label + " to the truck.", job, code, true);
        }

        if (code.startsWith("SHF-")) {
            Long shelfId;
            try {
                shelfId = Long.parseLong(code.substring(4));
            } catch (NumberFormatException e) {
                return fail("This sticker is not linked to a shelf.");
            }
            Shelf shelf = shelves.findById(shelfId).orElse(null);
            if (shelf == null) {
                return fail("This sticker is not linked to a shelf.");
            }
            Job active = jobs.findFirstByWorkerIdAndStatusOrderByIdAsc(worker.id, "RUNNING").orElse(null);
            if (active != null) {
                return ok("You already have a job running. Take the box to the truck and tap it.", active, code, false);
            }
            List<Job> here = new ArrayList<>();
            boolean givenToOthers = false;
            for (Job j : jobs.findByStatus("WAITING")) {
                Box b = j.boxId == null ? null : boxes.findById(j.boxId).orElse(null);
                if (b == null || !shelf.id.equals(b.shelfId)) continue;
                if (j.workerId == null || j.workerId.equals(worker.id)) here.add(j);
                else givenToOthers = true;
            }
            if (here.isEmpty()) {
                return fail(givenToOthers
                        ? "The jobs on shelf " + shelf.name + " are given to other workers."
                        : "You have no job on shelf " + shelf.name + ". Check your jobs list.");
            }
            here.sort((a, b) -> {
                int x = (a.workerId == null ? 1 : 0) - (b.workerId == null ? 1 : 0);
                return x != 0 ? x : Long.compare(a.id, b.id);
            });
            Job job = here.get(0);
            Box box = boxes.findById(job.boxId).orElse(null);
            job.workerId = worker.id;
            job.status = "RUNNING";
            job.startedAt = Instant.now();
            jobs.save(job);
            return ok("Timer started at shelf " + shelf.name + ". Take " + (box == null ? "the box" : box.label) + " to the truck.", job, code, true);
        }

        if (code.startsWith("TRK-")) {
            Truck truck = trucks.findByNfcCode(code).orElse(null);
            if (truck == null) {
                return fail("This sticker is not linked to a truck.");
            }
            Job job = jobs.findFirstByWorkerIdAndStatusAndTruckIdOrderByIdAsc(worker.id, "RUNNING", truck.id).orElse(null);
            if (job == null) {
                return fail("You have no running job for " + truck.name + ". Tap the shelf sticker first.");
            }
            job.finishedAt = Instant.now();
            job.actualSeconds = (int) Duration.between(job.startedAt, job.finishedAt).getSeconds();
            job.status = "DONE";
            jobs.save(job);
            learnInBackground();
            return ok("Job finished.", job, code, true);
        }

        return fail("This sticker is not a WareTwin sticker.");
    }

    private Box atLocation(String rack, int floorNo, int bay) {
        for (Shelf sh : shelves.findAll()) {
            if (!rack.equalsIgnoreCase(sh.name)) continue;
            com.waretwin.model.Floor f = floors.findById(sh.floorId).orElse(null);
            if (f == null || f.number != floorNo) continue;
            for (Box b : boxes.findByShelfId(sh.id)) if (b.bay == bay) return b;
        }
        return null;
    }

    private void learnInBackground() {
        if (!learning.compareAndSet(false, true)) return;
        java.util.concurrent.CompletableFuture.runAsync(() -> {
            try {
                model.train();
            } catch (Exception ignored) {
            } finally {
                learning.set(false);
            }
        });
    }

    @GetMapping("/stickers")
    public Map<String, Object> stickers() {
        List<Map<String, Object>> s = new ArrayList<>();
        for (Shelf sh : shelves.findAll()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", sh.name);
            m.put("code", String.format("SHF-%04d", sh.id));
            s.add(m);
        }
        List<Map<String, Object>> t = new ArrayList<>();
        for (Truck tr : trucks.findAll()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", tr.name);
            m.put("code", tr.nfcCode);
            t.add(m);
        }
        List<Map<String, Object>> racks = new ArrayList<>();
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (Shelf sh : shelves.findAll()) {
            com.waretwin.model.Floor f = floors.findById(sh.floorId).orElse(null);
            if (f == null || !seen.add(sh.name + "|" + f.number)) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("rack", sh.name);
            m.put("floor", f.number);
            m.put("bays", sh.bays);
            racks.add(m);
        }
        racks.sort((x, y) -> {
            int c = ((String) x.get("rack")).compareTo((String) y.get("rack"));
            return c != 0 ? c : Integer.compare((Integer) x.get("floor"), (Integer) y.get("floor"));
        });
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("racks", racks);
        out.put("shelves", s);
        out.put("trucks", t);
        return out;
    }

    private ResponseEntity<Map<String, Object>> ok(String message, Job job, String code, boolean record) {
        if (record) {
            Tap tap = new Tap();
            tap.jobId = job.id;
            tap.workerId = job.workerId;
            tap.nfcCode = code;
            tap.tappedAt = Instant.now();
            taps.save(tap);
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ok", true);
        body.put("message", message);
        body.put("job", job);
        return ResponseEntity.ok(body);
    }

    private ResponseEntity<Map<String, Object>> fail(String message) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ok", false);
        body.put("message", message);
        return ResponseEntity.ok(body);
    }
}