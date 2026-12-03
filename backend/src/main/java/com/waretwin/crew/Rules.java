package com.waretwin.crew;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.DoubleConsumer;
import java.util.function.DoubleSupplier;

public final class Rules {
    private Rules() {}

    public static double POINTS_PER_JOB = 2;
    public static double FLOOR2_TIMES = 1.5;
    public static double FLOOR3_TIMES = 2.0;
    public static double HEAVY_EXTRA = 1;
    public static double LONG_WALK_EXTRA = 1;
    public static int LONG_WALK_METERS = 40;
    public static double TEA_CREDIT = 8;
    public static double LUNCH_CREDIT = 20;
    public static double REST_PER_MINUTE = 0.15;
    public static int REST_GAP_CAP_MINUTES = 30;
    public static int GREEN_BELOW = 40;
    public static int RED_ABOVE = 70;
    public static int TOO_TIRED = 90;

    public static double SPRINTER_BELOW = 0.92;
    public static double EASY_ABOVE = 1.08;
    public static int MIN_JOBS_FOR_PACE = 5;

    public static double MIN_SHARE_OF_TEAM = 0.7;
    public static double BUSY_SHARE = 0.2;
    public static double FLOOR_SHARE_OF_CAPACITY = 0.5;
    public static double REVIEW_ABS_PACE = 1.2;
    public static int SHIFT_START_HOUR = 6;
    public static int SHIFT_END_HOUR = 18;
    public static int REVIEW_AFTER_SHORT_DAYS = 3;
    public static double REVIEW_SLOWER_THAN_TEAM = 1.10;
    public static int IDLE_GAP_MINUTES = 8;

    public static int URGENT_WAIT_SECONDS = 120;
    public static int NORMAL_WAIT_SECONDS = 300;
    public static int LOW_WAIT_SECONDS = 900;
    public static int URGENT_DEADLINE_MIN = 15;
    public static int NORMAL_DEADLINE_MIN = 60;
    public static int LOW_DEADLINE_MIN = 240;
    public static int QUICKEST_POOL = 5;

    public static int FATIGUE_FROM = 50;
    public static double FATIGUE_PER_POINT = 0.004;
    public static double TEA_START_HOUR = 10;
    public static int TEA_MINUTES = 12;
    public static double LUNCH_START_HOUR = 12.5;
    public static int LUNCH_MINUTES = 45;
    public static int GROUP_GAP_MINUTES = 15;
    public static int JAM_MINUTES = 10;

    private static class Param {
        final String key, group, label, unit;
        final double def;
        final DoubleSupplier get;
        final DoubleConsumer set;

        Param(String key, String group, String label, String unit, double def, DoubleSupplier get, DoubleConsumer set) {
            this.key = key; this.group = group; this.label = label; this.unit = unit;
            this.def = def; this.get = get; this.set = set;
        }
    }

    private static final Map<String, Param> PARAMS = new LinkedHashMap<>();

    private static void reg(String key, String group, String label, String unit, DoubleSupplier get, DoubleConsumer set) {
        PARAMS.put(key, new Param(key, group, label, unit, get.getAsDouble(), get, set));
    }

    static {
        String d = "Drain meter", p = "Pace and style", s = "Smart pick", t = "Day simulator", f = "Fair minimum";
        reg("pointsPerJob", d, "Points added by one job", "points", () -> POINTS_PER_JOB, v -> POINTS_PER_JOB = v);
        reg("floor2Times", d, "Floor 2 job counts this many times", "times", () -> FLOOR2_TIMES, v -> FLOOR2_TIMES = v);
        reg("floor3Times", d, "Floor 3 job counts this many times", "times", () -> FLOOR3_TIMES, v -> FLOOR3_TIMES = v);
        reg("heavyExtra", d, "Extra points for a heavy box", "points", () -> HEAVY_EXTRA, v -> HEAVY_EXTRA = v);
        reg("longWalkExtra", d, "Extra points for a long walk", "points", () -> LONG_WALK_EXTRA, v -> LONG_WALK_EXTRA = v);
        reg("longWalkMeters", d, "A walk is long above", "metres", () -> LONG_WALK_METERS, v -> LONG_WALK_METERS = (int) Math.round(v));
        reg("teaCredit", d, "Points taken off by a tea break", "points", () -> TEA_CREDIT, v -> TEA_CREDIT = v);
        reg("lunchCredit", d, "Points taken off by lunch", "points", () -> LUNCH_CREDIT, v -> LUNCH_CREDIT = v);
        reg("restPerMinute", d, "Points taken off per quiet minute", "points", () -> REST_PER_MINUTE, v -> REST_PER_MINUTE = v);
        reg("restGapCapMinutes", d, "Longest quiet gap that counts", "minutes", () -> REST_GAP_CAP_MINUTES, v -> REST_GAP_CAP_MINUTES = (int) Math.round(v));
        reg("greenBelow", d, "Green (fresh) below", "drain", () -> GREEN_BELOW, v -> GREEN_BELOW = (int) Math.round(v));
        reg("redAbove", d, "Red (very tired) above", "drain", () -> RED_ABOVE, v -> RED_ABOVE = (int) Math.round(v));
        reg("tooTired", d, "Not given new jobs at or above", "drain", () -> TOO_TIRED, v -> TOO_TIRED = (int) Math.round(v));

        reg("sprinterBelow", p, "Sprinter if pace score is below", "score", () -> SPRINTER_BELOW, v -> SPRINTER_BELOW = v);
        reg("easyAbove", p, "Easy-pace if pace score is above", "score", () -> EASY_ABOVE, v -> EASY_ABOVE = v);
        reg("minJobsForPace", p, "Jobs needed before a pace score is shown", "jobs", () -> MIN_JOBS_FOR_PACE, v -> MIN_JOBS_FOR_PACE = (int) Math.round(v));

        reg("minShareOfTeam", f, "Daily minimum, as a share of the crew's middle worker", "fraction", () -> MIN_SHARE_OF_TEAM, v -> MIN_SHARE_OF_TEAM = v);
        reg("busyShare", f, "Share of a shift a worker is normally on jobs", "fraction", () -> BUSY_SHARE, v -> BUSY_SHARE = v);
        reg("floorShareOfCapacity", f, "Fixed floor: share of a normal-pace shift", "fraction", () -> FLOOR_SHARE_OF_CAPACITY, v -> FLOOR_SHARE_OF_CAPACITY = v);
        reg("reviewAbsPace", f, "Also slow if the pace score is at least", "score", () -> REVIEW_ABS_PACE, v -> REVIEW_ABS_PACE = v);
        reg("shiftStartHour", f, "Shift starts at", "hour", () -> SHIFT_START_HOUR, v -> SHIFT_START_HOUR = (int) Math.round(v));
        reg("shiftEndHour", f, "Shift ends at", "hour", () -> SHIFT_END_HOUR, v -> SHIFT_END_HOUR = (int) Math.round(v));
        reg("reviewAfterShortDays", f, "Suggest a check after this many short days in the last 14", "days", () -> REVIEW_AFTER_SHORT_DAYS, v -> REVIEW_AFTER_SHORT_DAYS = (int) Math.round(v));
        reg("reviewSlowerThanTeam", f, "...and a pace score at least this times the middle worker's", "times", () -> REVIEW_SLOWER_THAN_TEAM, v -> REVIEW_SLOWER_THAN_TEAM = v);
        reg("idleGapMinutes", f, "Count a wait between jobs as idle after", "minutes", () -> IDLE_GAP_MINUTES, v -> IDLE_GAP_MINUTES = (int) Math.round(v));

        reg("urgentWaitSeconds", s, "Urgent job: longest wait for a worker", "seconds", () -> URGENT_WAIT_SECONDS, v -> URGENT_WAIT_SECONDS = (int) Math.round(v));
        reg("normalWaitSeconds", s, "Normal job: longest wait for a worker", "seconds", () -> NORMAL_WAIT_SECONDS, v -> NORMAL_WAIT_SECONDS = (int) Math.round(v));
        reg("lowWaitSeconds", s, "Low job: longest wait for a worker", "seconds", () -> LOW_WAIT_SECONDS, v -> LOW_WAIT_SECONDS = (int) Math.round(v));
        reg("urgentDeadlineMin", s, "Urgent job is due within", "minutes", () -> URGENT_DEADLINE_MIN, v -> URGENT_DEADLINE_MIN = (int) Math.round(v));
        reg("normalDeadlineMin", s, "Normal job is due within", "minutes", () -> NORMAL_DEADLINE_MIN, v -> NORMAL_DEADLINE_MIN = (int) Math.round(v));
        reg("lowDeadlineMin", s, "Low job is due within", "minutes", () -> LOW_DEADLINE_MIN, v -> LOW_DEADLINE_MIN = (int) Math.round(v));
        reg("quickestPool", s, "Normal job: choose among this many quickest workers", "workers", () -> QUICKEST_POOL, v -> QUICKEST_POOL = (int) Math.round(v));

        reg("fatigueFrom", t, "Workers slow down above drain", "drain", () -> FATIGUE_FROM, v -> FATIGUE_FROM = (int) Math.round(v));
        reg("fatiguePerPoint", t, "Slowdown for each drain point above that", "fraction", () -> FATIGUE_PER_POINT, v -> FATIGUE_PER_POINT = v);
        reg("teaStartHour", t, "Tea break starts at", "hour", () -> TEA_START_HOUR, v -> TEA_START_HOUR = v);
        reg("teaMinutes", t, "Tea break lasts", "minutes", () -> TEA_MINUTES, v -> TEA_MINUTES = (int) Math.round(v));
        reg("lunchStartHour", t, "Lunch starts at", "hour", () -> LUNCH_START_HOUR, v -> LUNCH_START_HOUR = v);
        reg("lunchMinutes", t, "Lunch lasts", "minutes", () -> LUNCH_MINUTES, v -> LUNCH_MINUTES = (int) Math.round(v));
        reg("groupGapMinutes", t, "Second half of the crew breaks later by", "minutes", () -> GROUP_GAP_MINUTES, v -> GROUP_GAP_MINUTES = (int) Math.round(v));
        reg("jamMinutes", t, "A queue this long counts as a jam", "minutes", () -> JAM_MINUTES, v -> JAM_MINUTES = (int) Math.round(v));
    }

    public static Map<String, Object> asMap() {
        Map<String, Object> m = new LinkedHashMap<>();
        for (Param p : PARAMS.values()) m.put(p.key, p.get.getAsDouble());
        return m;
    }

    public static List<Map<String, Object>> describe() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Param p : PARAMS.values()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("key", p.key);
            m.put("group", p.group);
            m.put("label", p.label);
            m.put("unit", p.unit);
            m.put("value", p.get.getAsDouble());
            m.put("default", p.def);
            out.add(m);
        }
        return out;
    }

    public static boolean known(String key) { return PARAMS.containsKey(key); }

    public static double defaultOf(String key) { return PARAMS.get(key).def; }

    public static double valueOf(String key) { return PARAMS.get(key).get.getAsDouble(); }

    public static String check(Map<String, Double> changes) {
        Map<String, Double> all = new LinkedHashMap<>();
        for (Param p : PARAMS.values()) all.put(p.key, p.get.getAsDouble());
        for (Map.Entry<String, Double> e : changes.entrySet()) {
            if (!PARAMS.containsKey(e.getKey())) return "Unknown setting: " + e.getKey();
            Double v = e.getValue();
            if (v == null || v.isNaN() || v.isInfinite() || v < 0) return "\"" + PARAMS.get(e.getKey()).label + "\" must be a number, zero or more.";
            all.put(e.getKey(), v);
        }
        if (all.get("greenBelow") >= all.get("redAbove")) return "\"Green below\" must be smaller than \"Red above\".";
        if (all.get("redAbove") >= all.get("tooTired")) return "\"Red above\" must be smaller than \"Not given new jobs at or above\".";
        if (all.get("tooTired") > 100) return "Drain goes from 0 to 100, so \"Not given new jobs at or above\" cannot be more than 100.";
        if (all.get("sprinterBelow") >= all.get("easyAbove")) return "\"Sprinter\" must be a smaller pace score than \"Easy-pace\".";
        if (all.get("busyShare") > 1) return "\"Share of a shift on jobs\" cannot be more than 1.";
        if (all.get("minShareOfTeam") > 1.5) return "\"Daily minimum\" is a share of the middle worker, so keep it at 1.5 or less.";
        if (all.get("shiftStartHour") >= all.get("shiftEndHour") || all.get("shiftEndHour") > 24) return "The shift must start before it ends (hours 0 to 24).";
        if (all.get("quickestPool") < 1) return "\"Choose among this many quickest workers\" must be at least 1.";
        if (all.get("minJobsForPace") < 1) return "\"Jobs needed before a pace score is shown\" must be at least 1.";
        if (all.get("teaStartHour") > 23 || all.get("lunchStartHour") > 23) return "Break start times are hours from 0 to 23.";
        return null;
    }

    public static void apply(String key, double value) {
        Param p = PARAMS.get(key);
        if (p != null) p.set.accept(value);
    }

    public static void resetAll() {
        for (Param p : PARAMS.values()) p.set.accept(p.def);
    }
}
