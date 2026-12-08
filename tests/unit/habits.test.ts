import { describe, expect, it } from "vitest";
import { completionRate, dueToday, habitStreak, isScheduled, logIntensity } from "@/features/habits/lib/habit-logic";

const base = { goal_type: "check" as const, target_value: 1, frequency_days: [] as number[], times_per_week: null, start_date: "2026-12-01" };
const log = (d: string, value = 1, status: "done" | "partial" | "rest" | "skipped" = "done") => ({ log_date: d, value, status });

describe("habit logic", () => {
  it("schedules weekday habits only on chosen days", () => {
    const h = { ...base, frequency_type: "weekdays" as const, frequency_days: [1, 3] }; // Mon, Wed
    expect(isScheduled(h, "2026-12-07")).toBe(true); // Monday
    expect(isScheduled(h, "2026-12-08")).toBe(false);
    expect(isScheduled(h, "2026-11-30")).toBe(false); // before start
  });
  it("daily streak skips today and resets on a miss", () => {
    const h = { ...base, frequency_type: "daily" as const };
    const logs = ["2026-12-01", "2026-12-02", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"].map((d) => log(d));
    expect(habitStreak(h, logs, "2026-12-08")).toEqual({ current: 4, longest: 4, unit: "day" });
  });
  it("rest days protect the streak", () => {
    const h = { ...base, frequency_type: "daily" as const };
    const logs = [log("2026-12-01"), log("2026-12-02", 0, "rest"), log("2026-12-03")];
    expect(habitStreak(h, logs, "2026-12-03").current).toBe(2);
    const logs2 = [log("2026-12-01"), log("2026-12-03")];
    expect(habitStreak(h, logs2, "2026-12-03", new Set(["2026-12-02"])).current).toBe(2);
  });
  it("quantity habits count only when the target is reached", () => {
    const h = { ...base, frequency_type: "daily" as const, goal_type: "quantity" as const, target_value: 8 };
    expect(logIntensity(h, log("2026-12-01", 4, "partial"))).toBe(0.5);
    expect(habitStreak(h, [log("2026-12-01", 8, "partial"), log("2026-12-02", 3, "partial")], "2026-12-03").current).toBe(0);
  });
  it("times-per-week streak counts weeks", () => {
    const h = { ...base, frequency_type: "times_per_week" as const, times_per_week: 2, start_date: "2026-11-23" };
    // week of Nov 23: 2 done, week of Nov 30: 2 done, current week Dec 7: 1 so far
    const logs = ["2026-11-24", "2026-11-26", "2026-12-01", "2026-12-03", "2026-12-07"].map((d) => log(d));
    expect(habitStreak(h, logs, "2026-12-08")).toEqual({ current: 2, longest: 2, unit: "week" });
    expect(dueToday(h, logs, "2026-12-08")).toBe(true);
    expect(dueToday(h, [...logs, log("2026-12-08")], "2026-12-09")).toBe(false);
  });
  it("completion rate excludes rest days", () => {
    const h = { ...base, frequency_type: "daily" as const };
    const logs = [log("2026-12-01"), log("2026-12-02", 0, "rest"), log("2026-12-03")];
    expect(completionRate(h, logs, "2026-12-01", "2026-12-04")).toBeCloseTo(2 / 3);
  });
});
