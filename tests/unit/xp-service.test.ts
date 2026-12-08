import { beforeEach, describe, expect, it } from "vitest";
import { LifeUpDB, getDB, setDB } from "@/lib/db/db";
import { setCurrentUser } from "@/lib/db/repo";
import { awardXp, revokeXp } from "@/features/gamification/lib/xp-service";
import { createTask, setTaskDone } from "@/features/tasks/lib/task-service";
import { createHabit, setHabitLog, toggleCheck } from "@/features/habits/lib/habit-service";

let n = 0;
beforeEach(async () => {
  setDB(new LifeUpDB(`test-${++n}`));
  setCurrentUser("u1");
});
const liveXp = async () => (await getDB().xp_events.toArray()).filter((e) => !e.deleted_at).reduce((s, e) => s + e.xp, 0);

describe("XP is never granted twice", () => {
  it("awardXp is idempotent per (type, source, date)", async () => {
    expect(await awardXp({ type: "habit_checkin", sourceId: "h", date: "2026-12-08", xp: 10 })).toBe(10);
    expect(await awardXp({ type: "habit_checkin", sourceId: "h", date: "2026-12-08", xp: 10 })).toBe(0);
    expect(await liveXp()).toBe(10);
    expect(await revokeXp("habit_checkin", "h", "2026-12-08")).toBe(10);
    expect(await liveXp()).toBe(0);
    expect(await awardXp({ type: "habit_checkin", sourceId: "h", date: "2026-12-08", xp: 10 })).toBe(10);
    expect(await getDB().xp_events.count()).toBe(1);
  });

  it("one-off task: done → undone → done on another day gives XP once", async () => {
    const t = await createTask({ title: "Viết báo cáo", priority: 3 });
    expect(await setTaskDone(t, true)).toBe(15);
    expect(await setTaskDone({ ...t, status: "done" }, true)).toBe(0);
    expect(await setTaskDone(t, false)).toBe(-15);
    expect(await setTaskDone(t, true)).toBe(15);
    expect(await liveXp()).toBe(15);
    expect(await getDB().outbox.count()).toBeGreaterThan(0);
  });

  it("recurring task earns XP once per occurrence", async () => {
    const t = await createTask({ title: "Chạy bộ", start_at: new Date(2026, 11, 1, 6).toISOString(), rrule: "FREQ=DAILY" });
    expect(await setTaskDone(t, true, "2026-12-07")).toBe(10);
    expect(await setTaskDone(t, true, "2026-12-07")).toBe(0);
    expect(await setTaskDone(t, true, "2026-12-08")).toBe(10);
    expect(await getDB().task_occurrences.count()).toBe(2);
  });

  it("respects the daily cap", async () => {
    for (let i = 0; i < 25; i++) await awardXp({ type: "task_done", sourceId: `t${i}`, date: "2026-12-08", xp: 10, dailyCap: 200 });
    expect(await liveXp()).toBe(200);
  });

  it("habit check-in + all-done bonus, taken back on undo", async () => {
    const a = await createHabit({ name: "Thiền" });
    const b = await createHabit({ name: "Uống nước", goal_type: "quantity", target_value: 8, unit: "ly" });
    const d = (await import("@/lib/dates")).toDateKey();
    expect(await toggleCheck(a, d, true)).toBe(10);
    expect(await setHabitLog(b, d, 4)).toBe(0);
    expect(await setHabitLog(b, d, 8)).toBe(30); // 10 check-in + 20 all-done bonus
    expect(await setHabitLog(b, d, 8)).toBe(0);
    expect(await toggleCheck(a, d, false)).toBe(-30);
    expect(await liveXp()).toBe(10);
  });
});
