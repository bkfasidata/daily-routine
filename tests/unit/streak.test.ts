import { describe, expect, it } from "vitest";
import { computeDailyStreak } from "@/features/gamification/lib/streak";
import { dateRange } from "@/lib/dates";

describe("daily streak", () => {
  it("is zero without activity", () => {
    expect(computeDailyStreak([], [], "2026-12-08").current).toBe(0);
  });
  it("counts consecutive days and does not break on an unfinished today", () => {
    const r = computeDailyStreak(["2026-12-05", "2026-12-06", "2026-12-07"], [], "2026-12-08");
    expect(r.current).toBe(3);
    expect(r.longest).toBe(3);
  });
  it("resets after a missed day without freezes", () => {
    const r = computeDailyStreak(["2026-12-01", "2026-12-02", "2026-12-04"], [], "2026-12-04");
    expect(r.current).toBe(1);
    expect(r.longest).toBe(2);
  });
  it("rest days bridge without counting", () => {
    const r = computeDailyStreak(["2026-12-01", "2026-12-03"], ["2026-12-02"], "2026-12-03");
    expect(r.current).toBe(2);
  });
  it("earns a freeze every 7 days and spends it on a missed day", () => {
    const week = dateRange("2026-11-01", "2026-11-07");
    const r = computeDailyStreak([...week, "2026-11-09"], [], "2026-11-09");
    expect(r.current).toBe(8);
    expect(r.frozenDates).toEqual(["2026-11-08"]);
    expect(r.freezesAvailable).toBe(0);
  });
  it("caps freezes at 3", () => {
    const days = dateRange("2026-01-01", "2026-02-15");
    expect(computeDailyStreak(days, [], "2026-02-15").freezesAvailable).toBe(3);
  });
});
