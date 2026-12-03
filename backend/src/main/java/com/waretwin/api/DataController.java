package com.waretwin.api;

import com.waretwin.ml.LayoutSnapshot;
import com.waretwin.ml.SampleDataService;
import com.waretwin.ml.TimeModel;
import com.waretwin.ml.WarehouseGeometry;
import com.waretwin.model.Box;
import com.waretwin.model.Job;
import com.waretwin.model.Shelf;
import com.waretwin.model.Truck;
import com.waretwin.model.Worker;
import com.waretwin.repo.JobRepo;
import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/data")
public class DataController {
    private final JobRepo jobs;
    private final LayoutSnapshot.Loader loader;
    private final SampleDataService sample;

    public DataController(JobRepo jobs, LayoutSnapshot.Loader loader, SampleDataService sample) {
        this.jobs = jobs;
        this.loader = loader;
        this.sample = sample;
    }

    private List<Job> doneJobsOf(Long warehouseId, LayoutSnapshot snap) {
        return jobs.findAll().stream()
                .filter(j -> "DONE".equals(j.status) && j.actualSeconds != null && j.startedAt != null)
                .filter(j -> { Box b = snap.boxes.get(j.boxId); return b != null && warehouseId.equals(snap.warehouseOfBox(b)); })
                .sorted(Comparator.comparing((Job j) -> j.startedAt))
                .toList();
    }

    @GetMapping("/summary")
    public Map<String, Object> summary(@RequestParam Long warehouseId) {
        List<Job> done = doneJobsOf(warehouseId, loader.load());
        long samples = done.stream().filter(j -> Boolean.TRUE.equals(j.sample)).count();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("finishedJobs", done.size());
        out.put("sampleJobs", samples);
        out.put("realJobs", done.size() - samples);
        out.put("from", done.isEmpty() ? null : done.get(0).startedAt.toString());
        out.put("to", done.isEmpty() ? null : done.get(done.size() - 1).startedAt.toString());
        return out;
    }

    public record GenerateRequest(Long warehouseId, Integer days) {}

    @PostMapping("/generate")
    public ResponseEntity<?> generate(@RequestBody GenerateRequest r) {
        if (r.warehouseId() == null) return ResponseEntity.badRequest().body(Map.of("message", "Choose a warehouse."));
        int days = r.days() == null ? 30 : Math.min(Math.max(r.days(), 1), 90);
        try {
            int n = sample.generate(r.warehouseId(), days);
            return ResponseEntity.ok(Map.of("created", n));
        } catch (IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @DeleteMapping("/sample")
    public Map<String, Object> deleteSample(@RequestParam Long warehouseId) {
        return Map.of("deleted", sample.delete(warehouseId));
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> export(@RequestParam Long warehouseId) throws Exception {
        LayoutSnapshot snap = loader.load();
        List<Job> done = doneJobsOf(warehouseId, snap);
        WarehouseGeometry geo = snap.geo(warehouseId);
        DateTimeFormatter day = DateTimeFormatter.ofPattern("yyyy-MM-dd"), time = DateTimeFormatter.ofPattern("HH:mm:ss");

        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Font bold = wb.createFont();
            bold.setBold(true);
            CellStyle head = wb.createCellStyle();
            head.setFont(bold);

            Sheet s = wb.createSheet("Jobs");
            String[] cols = { "Job", "Date", "Start", "End", "Worker", "Box", "Floor", "Shelf", "Bay", "Heavy", "Truck",
                    "Walk (m)", "Priority", "Expected (s)", "Real (s)", "Source" };
            Row h = s.createRow(0);
            for (int i = 0; i < cols.length; i++) { h.createCell(i).setCellValue(cols[i]); h.getCell(i).setCellStyle(head); }
            int r = 1;
            for (Job j : done) {
                Box box = snap.boxes.get(j.boxId);
                Truck truck = snap.trucks.get(j.truckId);
                Shelf shelf = snap.shelves.get(box.shelfId);
                Worker w = j.workerId == null ? null : snap.workers.get(j.workerId);
                ZonedDateTime st = j.startedAt.atZone(TimeModel.ZONE);
                ZonedDateTime en = j.finishedAt == null ? st.plusSeconds(j.actualSeconds) : j.finishedAt.atZone(TimeModel.ZONE);
                Row row = s.createRow(r++);
                int c = 0;
                row.createCell(c++).setCellValue(j.id);
                row.createCell(c++).setCellValue(st.format(day));
                row.createCell(c++).setCellValue(st.format(time));
                row.createCell(c++).setCellValue(en.format(time));
                row.createCell(c++).setCellValue(w == null ? "" : w.name);
                row.createCell(c++).setCellValue(box.label);
                row.createCell(c++).setCellValue(geo.floorNumber(box));
                row.createCell(c++).setCellValue(shelf == null ? "" : shelf.name);
                row.createCell(c++).setCellValue(box.bay);
                row.createCell(c++).setCellValue(box.heavy ? "Yes" : "No");
                row.createCell(c++).setCellValue(truck == null ? "" : truck.name);
                row.createCell(c++).setCellValue(j.walkMeters != null ? j.walkMeters : (truck == null ? 0 : (int) Math.round(geo.walk(box, truck))));
                row.createCell(c++).setCellValue(j.priority == null ? "" : j.priority);
                row.createCell(c++).setCellValue(j.expectedSeconds == null ? 0 : j.expectedSeconds);
                row.createCell(c++).setCellValue(j.actualSeconds);
                row.createCell(c++).setCellValue(Boolean.TRUE.equals(j.sample) ? "Sample" : "Real taps");
            }
            s.createFreezePane(0, 1);
            for (int i = 0; i < cols.length; i++) s.setColumnWidth(i, i == 4 ? 6500 : 3400);

            Sheet a = wb.createSheet("About");
            String[] lines = {
                "WareTwin job history",
                "Exported: " + Instant.now().atZone(TimeModel.ZONE).format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")),
                "Rows marked Sample were generated by WareTwin from simple rules of thumb. They are not real measurements.",
                "Rows marked Real taps come from NFC taps on boxes and trucks.",
                "Walk (m) is the length of the route box -> aisle -> dock door -> truck.",
                "Expected (s) is what the system expected when the job was created. Real (s) is the time between the two taps.",
            };
            for (int i = 0; i < lines.length; i++) a.createRow(i).createCell(0).setCellValue(lines[i]);
            a.setColumnWidth(0, 22000);
            a.getRow(0).getCell(0).setCellStyle(head);

            wb.write(out);
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"waretwin_jobs.xlsx\"")
                    .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .body(out.toByteArray());
        }
    }
}