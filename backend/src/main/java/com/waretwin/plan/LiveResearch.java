package com.waretwin.plan;

import com.waretwin.model.DemandSignal;
import com.waretwin.repo.DemandSignalRepo;
import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.xml.parsers.DocumentBuilderFactory;
import org.springframework.stereotype.Service;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

@Service
public class LiveResearch {
    record Topic(String title, String query, List<String> keywords, String category, String product,
                 int windowDays, int liftLow, int liftHigh, String confidence, String reason) {}

    private static final List<Topic> TOPICS = List.of(
        new Topic("Gaming launches", "video game console launch India", List.of("console", "playstation", "xbox", "gaming", "game"),
            "Electronics", "Consoles, controllers, headsets", 21, 5, 20, "LOW",
            "News about console and game launches in India. Gamers buy consoles and accessories around big launches."),
        new Topic("Online sales on gadgets", "Amazon Flipkart sale India electronics", List.of("sale", "offer", "discount", "deal"),
            "Electronics", "Phones, TVs, laptops", 10, 8, 20, "MEDIUM",
            "Big online sales pull orders in. When many headlines talk about sales, order volume usually rises."),
        new Topic("Smartphone launches and price changes", "smartphone launch OR price hike India", List.of("launch", "price hike", "price cut", "price"),
            "Electronics", "Smartphones and accessories", 10, 0, 10, "LOW",
            "New launches and price changes make some buyers rush, and others wait."),
        new Topic("Appliance sales", "air conditioner OR refrigerator OR washing machine sale India", List.of("sale", "offer", "discount", "price"),
            "Appliances", "ACs, fridges, washing machines", 14, 5, 15, "LOW",
            "Appliance offers and price news can lift orders for home appliances."),
        new Topic("Wedding season", "wedding season India shopping", List.of("wedding", "marriage", "muhurat"),
            "Textiles", "Sarees, ethnic wear, gifts", 14, 15, 35, "MEDIUM",
            "Wedding dates bring clothes and gift purchases just before each date."),
        new Topic("Pongal shopping", "Pongal Chennai shopping", List.of("pongal"),
            "Food", "Rice, jaggery, ghee, sweets", 14, 15, 40, "MEDIUM",
            "Families in Tamil Nadu stock up on food and sweets for Pongal."),
        new Topic("Pongal new clothes", "Pongal Chennai textiles clothes", List.of("pongal", "cloth", "saree", "textile"),
            "Textiles", "Sarees, dhotis, kids wear", 14, 15, 35, "MEDIUM",
            "New clothes are traditionally bought for Pongal."),
        new Topic("Christmas and New Year gifts", "Christmas New Year gifts sale India", List.of("christmas", "new year", "gift"),
            "Electronics", "Gadgets and gift items", 14, 8, 20, "MEDIUM",
            "Christmas and year-end sales bring gift buying."),
        new Topic("Christmas and New Year food", "Christmas cakes hampers Chennai", List.of("christmas", "cake", "hamper", "new year"),
            "Food", "Cakes, cookies, hampers", 14, 15, 35, "MEDIUM",
            "Bakers and gift shops get a rush before Christmas and New Year's Eve."),
        new Topic("Rain and cyclone alerts for Chennai", "Chennai rain alert OR cyclone Tamil Nadu", List.of("rain", "cyclone", "flood", "alert"),
            "Machinery", "Water pumps, repair goods", 7, 3, 12, "LOW",
            "Heavy rain can raise orders for pumps and repair goods."),
        new Topic("Board exams", "Tamil Nadu board exam 2027", List.of("exam", "board", "sslc", "hsc", "practical"),
            "Stationery", "Pens, geometry boxes, exam pads", 30, 10, 25, "LOW",
            "Exam weeks bring stationery buying in the weeks before."),
        new Topic("Online shopping growth", "India online shopping orders growth", List.of("growth", "orders", "e-commerce", "ecommerce", "online"),
            null, "All products", 14, 2, 6, "MEDIUM",
            "General growth in online orders adds a small lift everywhere.")
    );

    record HolidayRule(String word, String category, String product, int daysBefore, int liftLow, int liftHigh) {}
    private static final List<HolidayRule> HOLIDAYS = List.of(
        new HolidayRule("christmas", "Food", "Cakes, cookies, hampers", 10, 15, 35),
        new HolidayRule("christmas", "Textiles", "Party wear, sweaters", 10, 10, 25),
        new HolidayRule("republic", "Electronics", "Phones, TVs, laptops", 11, 10, 30),
        new HolidayRule("new year", "Food", "Party food and sweets", 7, 10, 25),
        new HolidayRule("holi", "Textiles", "White clothes, colours", 7, 10, 25),
        new HolidayRule("diwali", "Electronics", "Gifts and gadgets", 14, 20, 50),
        new HolidayRule("pongal", "Food", "Rice, jaggery, ghee", 10, 15, 40));

    private static final DateTimeFormatter RSS_DATE = DateTimeFormatter.RFC_1123_DATE_TIME;
    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    private final DemandSignalRepo repo;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).followRedirects(HttpClient.Redirect.NORMAL).build();

    public LiveResearch(DemandSignalRepo repo) { this.repo = repo; }

    private static String headlineTitle(String t) {
        int i = t.lastIndexOf(" - ");
        String x = i > 20 ? t.substring(0, i) : t;
        return x.length() > 200 ? x.substring(0, 197) + "..." : x;
    }

    record Headline(String title, String publisher, String link, OffsetDateTime when) {}

    private static final List<String> OLD_TITLES = List.of("Online shopping keeps growing in 2026", "Christmas gifting sales",
        "Christmas and year-end clothing sales", "Rainy season: pumps and repair goods", "Pongal shopping run-up", "Pongal new clothes",
        "GTA 6 has launched, so PS5 buying is up", "Winter wedding season", "Wedding gifts and new homes", "Christmas and New Year gifting",
        "Christmas and New Year clothing", "Pongal: food and sweets", "Pongal: new clothes", "Republic Day online sales",
        "Board exams and practicals approach", "Northeast monsoon rain", "Online orders keep growing");

    public void purgeBuiltIn(Long warehouseId) {
        Set<String> seen = new LinkedHashSet<>();
        for (DemandSignal x : repo.findByWarehouseIdOrderByStartDateAsc(warehouseId)) {
            boolean builtIn = "RESEARCH".equals(x.origin) || (x.title != null && (OLD_TITLES.contains(x.title) || x.title.startsWith("Christmas cakes, hampers")));
            boolean mine = "LIVE".equals(x.origin);
            String key = x.title + "|" + x.category + "|" + x.startDate + "|" + x.endDate;
            if ((builtIn && !mine) || !seen.add(key)) repo.deleteById(x.id);
        }
    }

    private final java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(3, r -> { Thread t = new Thread(r, "live-news"); t.setDaemon(true); return t; });

    public Map<String, Object> refresh(Long warehouseId) {
        purgeBuiltIn(warehouseId);
        LocalDate today = LocalDate.now(IST);
        List<String> problems = new ArrayList<>();

        Map<Topic, CompletableFuture<List<Headline>>> pending = new LinkedHashMap<>();
        for (Topic t : TOPICS) pending.put(t, CompletableFuture.supplyAsync(() -> news(t.query()), pool));
        Map<String, LocalDate> holidays = new LinkedHashMap<>();
        boolean fixedDates = false;
        try { holidays = holidays(today); } catch (Exception e) { problems.add("Public holiday site could not be read (" + shortMsg(e) + "). Using fixed-date holidays instead."); }
        if (holidays.isEmpty()) { holidays = fixedHolidays(today); fixedDates = true; }

        List<DemandSignal> made = new ArrayList<>();
        int searches = 0, reached = 0;
        for (var e : pending.entrySet()) {
            Topic t = e.getKey();
            searches++;
            List<Headline> items;
            try { items = e.getValue().get(); reached++; }
            catch (Exception ex) { problems.add(t.title() + ": " + shortMsg(ex)); continue; }
            List<Headline> hits = new ArrayList<>();
            Set<String> seen = new LinkedHashSet<>();
            for (Headline h : items) {
                if (h.when().isBefore(OffsetDateTime.now().minusDays(14))) continue;
                String low = h.title().toLowerCase(Locale.ROOT);
                if (t.keywords().stream().noneMatch(low::contains)) continue;
                if (seen.add(low)) hits.add(h);
            }
            if (hits.size() < 3) continue;
            hits.sort((a, b) -> b.when().compareTo(a.when()));
            Headline top = hits.get(0);
            int high = t.liftLow() + (int) Math.round((t.liftHigh() - t.liftLow()) * Math.min(1.0, hits.size() / 12.0));
            high = Math.max(high, t.liftLow());
            DemandSignal s = base(warehouseId, "NEWS", headlineTitle(top.title()), t.category(), t.product());
            s.startDate = today;
            s.endDate = today.plusDays(t.windowDays());
            s.liftLow = t.liftLow();
            s.liftHigh = high;
            s.confidence = hits.size() >= 8 ? t.confidence() : "LOW";
            s.reason = t.title() + ": " + t.reason() + " " + hits.size() + " news reports in the last 14 days match this.";
            s.evidence = "Latest headline: " + top.title();
            s.source = top.publisher();
            s.sourceUrl = top.link();
            s.note = "Read live on " + today + ". The % range is our assumption; more headlines move it up.";
            made.add(s);
        }

        final boolean fixedUsed = fixedDates;
        for (var h : holidays.entrySet()) {
            String low = h.getKey().toLowerCase(Locale.ROOT);
            for (HolidayRule r : HOLIDAYS) {
                if (!low.contains(r.word())) continue;
                LocalDate day = h.getValue();
                DemandSignal s = base(warehouseId, "CALENDAR", h.getKey() + " (" + r.category() + ")", r.category(), r.product());
                s.startDate = day.minusDays(r.daysBefore());
                s.endDate = day;
                s.liftLow = r.liftLow();
                s.liftHigh = r.liftHigh();
                s.confidence = "MEDIUM";
                s.reason = h.getKey() + " is on " + day + ". Orders for this category usually build in the days before it.";
                s.evidence = "Public holiday in India on " + day + (fixedUsed ? " (fixed-date holiday)." : " (Nager.Date holiday calendar).");
                s.source = fixedUsed ? "Fixed-date Indian holidays" : "Nager.Date public holidays";
                s.sourceUrl = fixedUsed ? "https://www.india.gov.in/calendar" : "https://date.nager.at/PublicHoliday/Country/IN";
                s.note = "The date is real. The % range is our assumption.";
                made.add(s);
            }
        }

        for (DemandSignal old : repo.findByWarehouseIdOrderByStartDateAsc(warehouseId)) {
            if ("LIVE".equals(old.origin)) repo.deleteById(old.id);
        }
        for (DemandSignal s : made) { s.origin = "LIVE"; repo.save(s); }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("searches", searches);
        out.put("reached", reached);
        out.put("holidaysFound", holidays.size());
        out.put("added", made.size());
        out.put("when", ZonedDateTime.now(IST).format(DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm")));
        out.put("problems", problems);
        out.put("online", reached > 0 || !holidays.isEmpty());
        return out;
    }

    private static DemandSignal base(Long wid, String kind, String title, String category, String product) {
        DemandSignal s = new DemandSignal();
        s.warehouseId = wid; s.kind = kind; s.title = title; s.category = category; s.product = product;
        return s;
    }

    private static String shortMsg(Exception e) {
        Throwable c = e; while (c.getCause() != null) c = c.getCause();
        String m = c.getMessage();
        return c.getClass().getSimpleName() + (m == null ? "" : ": " + (m.length() > 90 ? m.substring(0, 90) : m));
    }

    private List<Headline> news(String query) {
        try {
            String url = "https://news.google.com/rss/search?q=" + URLEncoder.encode(query + " when:14d", StandardCharsets.UTF_8) + "&hl=en-IN&gl=IN&ceid=IN:en";
            HttpResponse<byte[]> res = null;
            for (int attempt = 0; attempt < 3; attempt++) {
                res = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10))
                    .header("User-Agent", "Mozilla/5.0 WareTwin").GET().build(), HttpResponse.BodyHandlers.ofByteArray());
                if (res.statusCode() != 429 && res.statusCode() != 503) break;
                Thread.sleep(1500L * (attempt + 1));
            }
            if (res.statusCode() != 200) throw new IllegalStateException("news site answered " + res.statusCode());
            DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
            f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            var doc = f.newDocumentBuilder().parse(new ByteArrayInputStream(res.body()));
            NodeList items = doc.getElementsByTagName("item");
            List<Headline> out = new ArrayList<>();
            for (int i = 0; i < items.getLength(); i++) {
                Element it = (Element) items.item(i);
                String title = text(it, "title"), link = text(it, "link"), date = text(it, "pubDate");
                if (title == null || date == null) continue;
                String publisher = text(it, "source");
                if (publisher == null) publisher = "News";
                String clean = title.endsWith(" - " + publisher) ? title.substring(0, title.length() - publisher.length() - 3) : title;
                out.add(new Headline(clean, publisher, link, OffsetDateTime.parse(date, RSS_DATE)));
            }
            return out;
        } catch (RuntimeException e) { throw e; }
        catch (Exception e) { throw new IllegalStateException(shortMsg(e), e); }
    }

    private static String text(Element parent, String tag) {
        NodeList n = parent.getElementsByTagName(tag);
        return n.getLength() == 0 ? null : n.item(0).getTextContent().trim();
    }

    private Map<String, LocalDate> fixedHolidays(LocalDate today) {
        Map<String, LocalDate> out = new LinkedHashMap<>();
        for (int year : new int[] {today.getYear(), today.getYear() + 1}) {
            Map<String, LocalDate> all = new LinkedHashMap<>();
            all.put("Christmas Day", LocalDate.of(year, 12, 25));
            all.put("New Year's Day", LocalDate.of(year, 1, 1));
            all.put("Pongal", LocalDate.of(year, 1, 14));
            all.put("Republic Day", LocalDate.of(year, 1, 26));
            for (var e : all.entrySet()) if (!e.getValue().isBefore(today) && !e.getValue().isAfter(today.plusDays(60))) out.put(e.getKey(), e.getValue());
        }
        return out;
    }

    private Map<String, LocalDate> holidays(LocalDate today) throws Exception {
        Map<String, LocalDate> out = new LinkedHashMap<>();
        Pattern p = Pattern.compile("\"date\":\"(\\d{4}-\\d{2}-\\d{2})\",\"localName\":\"([^\"]*)\",\"name\":\"([^\"]*)\"");
        for (int year : new int[] {today.getYear(), today.getYear() + 1}) {
            HttpResponse<String> res = http.send(HttpRequest.newBuilder(URI.create("https://date.nager.at/api/v3/PublicHolidays/" + year + "/IN"))
                .timeout(Duration.ofSeconds(10)).GET().build(), HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() == 204) continue;
            if (res.statusCode() != 200) throw new IllegalStateException("holiday site answered " + res.statusCode());
            Matcher m = p.matcher(res.body());
            while (m.find()) {
                LocalDate d = LocalDate.parse(m.group(1));
                if (d.isBefore(today) || d.isAfter(today.plusDays(60))) continue;
                out.put(m.group(3), d);
            }
        }
        return out;
    }
}
