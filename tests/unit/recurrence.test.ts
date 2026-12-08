import { describe, expect, it } from "vitest";
import { buildRRule, expandTask, parseRepeatKind } from "@/features/tasks/lib/recurrence";

describe("recurrence", () => {
  it("builds and parses rules", () => {
    expect(buildRRule("weekly", { byDay: [1, 3] })).toBe("FREQ=WEEKLY;BYDAY=MO,WE");
    expect(parseRepeatKind("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR")).toBe("weekdays");
    expect(buildRRule("none")).toBeNull();
  });
  it("expands a daily task at local wall-clock time", () => {
    const start = new Date(2026, 11, 1, 7, 30);
    const end = new Date(2026, 11, 1, 8, 0);
    const occ = expandTask({ start_at: start.toISOString(), end_at: end.toISOString(), due_date: null, rrule: "FREQ=DAILY" }, new Date(2026, 11, 3), new Date(2026, 11, 5, 23, 59));
    expect(occ.map((o) => o.date)).toEqual(["2026-12-03", "2026-12-04", "2026-12-05"]);
    expect(occ[0].start.getHours()).toBe(7);
    expect(occ[0].start.getMinutes()).toBe(30);
    expect(occ[0].end!.getTime() - occ[0].start.getTime()).toBe(30 * 60000);
  });
  it("expands weekly BYDAY and monthly rules", () => {
    const start = new Date(2026, 11, 1, 9, 0); // Tue
    const w = expandTask({ start_at: start.toISOString(), end_at: null, due_date: null, rrule: "FREQ=WEEKLY;BYDAY=MO,FR" }, new Date(2026, 11, 1), new Date(2026, 11, 14, 23, 59));
    expect(w.map((o) => o.date)).toEqual(["2026-12-04", "2026-12-07", "2026-12-11", "2026-12-14"]);
    const m = expandTask({ start_at: null, end_at: null, due_date: "2026-01-31", rrule: "FREQ=MONTHLY" }, new Date(2026, 0, 1), new Date(2026, 3, 30));
    expect(m.map((o) => o.date)).toEqual(["2026-01-31", "2026-03-31"]);
  });
  it("returns a one-off task only inside the range", () => {
    const t = { start_at: new Date(2026, 11, 8, 10).toISOString(), end_at: null, due_date: null, rrule: null };
    expect(expandTask(t, new Date(2026, 11, 8), new Date(2026, 11, 8, 23, 59))).toHaveLength(1);
    expect(expandTask(t, new Date(2026, 11, 9), new Date(2026, 11, 10))).toHaveLength(0);
  });
});
