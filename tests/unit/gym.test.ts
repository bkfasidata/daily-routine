import { beforeEach, describe, expect, it } from "vitest";
import { LifeUpDB, getDB, setDB } from "@/lib/db/db";
import { setCurrentUser } from "@/lib/db/repo";
import type { Workout, WorkoutSet } from "@/lib/types";
import { bestsByExercise, epley1RM, muscleRecovery, strengthSeries, workoutMinutes } from "@/features/gym/lib/gym-logic";
import { LIB_BY_ID, LIBRARY } from "@/features/gym/lib/library";
import { addExerciseToWorkout, addSet, deleteWorkout, finishWorkout, savePlan, startWorkout, updateSet } from "@/features/gym/lib/gym-service";

const base = { user_id: "u1", created_at: "", updated_at: "", deleted_at: null };
const W = (id: string, date: string, ended = true): Workout => ({
  ...base, id, template_id: null, title: "", workout_date: date, started_at: `${date}T10:00:00.000Z`, ended_at: ended ? `${date}T11:00:00.000Z` : null, notes: null,
});
const S = (id: string, workout: string, ex: string, reps: number, kg: number, done = true): WorkoutSet => ({
  ...base, id, workout_id: workout, exercise_id: ex, exercise_order: 0, set_no: 1, reps, weight_kg: kg, rest_sec: 90, rpe: null, done, completed_at: null,
});

describe("gym logic", () => {
  it("estimates 1RM with Epley", () => {
    expect(epley1RM(100, 1)).toBe(100);
    expect(epley1RM(100, 10)).toBe(133.3);
    expect(epley1RM(60, 5)).toBe(70);
    expect(epley1RM(0, 10)).toBe(0);
    expect(epley1RM(50, 0)).toBe(0);
  });

  it("finds bests only from ticked sets of finished workouts", () => {
    const workouts = [W("a", "2026-12-01"), W("b", "2026-12-04"), W("c", "2026-12-05", false)];
    const sets = [
      S("1", "a", "bench-press", 8, 80),
      S("2", "a", "bench-press", 8, 80),
      S("3", "b", "bench-press", 3, 90),
      S("4", "b", "bench-press", 12, 60, false), // not ticked
      S("5", "c", "bench-press", 5, 120), // workout not finished
    ];
    const b = bestsByExercise(sets, workouts).get("bench-press")!;
    expect(b.get("max_weight")).toMatchObject({ value: 90, workout_id: "b" });
    expect(b.get("est_1rm")).toMatchObject({ value: 101.3, workout_id: "a" }); // 80×(1+8/30)
    expect(b.get("max_reps")).toMatchObject({ value: 8, date: "2026-12-01" }); // tie keeps the earlier one
    expect(b.get("max_volume")).toMatchObject({ value: 1280, workout_id: "a" });
  });

  it("builds a strength series per workout date", () => {
    const series = strengthSeries("squat", [S("1", "a", "squat", 5, 100), S("2", "a", "squat", 5, 105), S("3", "b", "squat", 3, 110)], [W("a", "2026-12-01"), W("b", "2026-12-03")]);
    expect(series).toEqual([
      { date: "2026-12-01", e1rm: 122.5, volume: 1025, maxWeight: 105, reps: 5 },
      { date: "2026-12-03", e1rm: 121, volume: 330, maxWeight: 110, reps: 3 },
    ]);
  });

  it("tracks recovery per muscle, counting secondary muscles at half", () => {
    const now = new Date("2026-12-08T12:00:00.000Z");
    const w = { ...W("a", "2026-12-07"), ended_at: "2026-12-07T12:00:00.000Z" };
    const sets = [1, 2, 3, 4].map((i) => ({ ...S(`s${i}`, "a", "bench-press", 8, 80), completed_at: "2026-12-07T12:00:00.000Z" }));
    const muscleOf = (id: string) => {
      const e = LIB_BY_ID.get(id);
      return e && { muscle: e.muscle, secondary: e.secondary };
    };
    const r = new Map(muscleRecovery(sets, [w], muscleOf, now).map((m) => [m.muscle, m]));
    expect(r.get("chest")!.recovery).toBeCloseTo(24 / 72, 2);
    expect(r.get("chest")!.sets7d).toBe(4);
    expect(r.get("triceps")!.sets7d).toBe(2);
    expect(r.get("triceps")!.recovery).toBeCloseTo(24 / 48, 2);
    expect(r.get("quads")).toMatchObject({ recovery: 1, lastAt: null });
  });

  it("workout duration in minutes", () => {
    expect(workoutMinutes(W("a", "2026-12-01"))).toBe(60);
  });

  it("library ids are unique and every entry has steps in both languages", () => {
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length);
    for (const e of LIBRARY) expect(e.steps.vi.length && e.steps.en.length).toBeTruthy();
  });
});

describe("gym service", () => {
  let n = 0;
  beforeEach(() => {
    setDB(new LifeUpDB(`gym-${++n}`));
    setCurrentUser("u1");
  });
  const liveXp = async (type?: string) =>
    (await getDB().xp_events.toArray()).filter((e) => !e.deleted_at && (!type || e.event_type === type)).reduce((s, e) => s + e.xp, 0);
  const liveSets = async (w: string) => (await getDB().workout_sets.where("workout_id").equals(w).toArray()).filter((s) => !s.deleted_at).sort((a, b) => a.set_no - b.set_no);

  it("starts from a plan, logs sets, finishes once, then beats a record", async () => {
    const plan = await savePlan(null, { name: "Push", weekdays: [1, 4], color: "#ef4444", notes: null }, [
      { exercise_id: "bench-press", target_sets: 2, target_reps: 8, target_weight: 60, rest_sec: 120 },
    ]);
    const w1 = await startWorkout(plan.id);
    expect(await startWorkout(null)).toMatchObject({ id: w1.id }); // only one running
    let sets = await liveSets(w1.id);
    expect(sets.map((s) => [s.reps, s.weight_kg, s.rest_sec])).toEqual([[8, 60, 120], [8, 60, 120]]);
    for (const s of sets) await updateSet(s, { done: true });

    const r1 = await finishWorkout({ ...w1, started_at: new Date(Date.now() - 45 * 60000).toISOString() });
    expect(r1.minutes).toBe(45);
    expect(r1.records).toEqual([]); // first time is a baseline, no PR XP
    expect(await liveXp("workout_done")).toBe(40);
    expect(await liveXp("focus_minutes")).toBe(20);
    const again = await finishWorkout((await getDB().workouts.get(w1.id))!);
    expect(again.gained).toBe(0); // no double XP
    expect((await getDB().time_logs.toArray()).filter((l) => l.activity === "gym")).toHaveLength(1);
    const pr = (await getDB().personal_records.toArray()).find((p) => p.type === "max_weight")!;
    expect(pr.value).toBe(60);

    // next session pre-fills from last time; heavier set = new record
    const w2 = await startWorkout(plan.id);
    sets = await liveSets(w2.id);
    await updateSet(sets[0], { weight_kg: 70, done: true });
    expect((await liveSets(w2.id))[1].weight_kg).toBe(70); // carried to the next untouched set
    const extra = await addSet(w2.id, "bench-press");
    expect(extra.set_no).toBe(3);
    const r2 = await finishWorkout(w2);
    expect(r2.records.map((r) => r.type).sort()).toEqual(["est_1rm", "max_weight"]); // set 2 not ticked, volume 560 < 960
    expect(await liveXp("personal_record")).toBe(30);
    expect((await getDB().personal_records.toArray()).find((p) => p.type === "max_weight")!.value).toBe(70);

    // deleting it takes back its XP and restores the old record
    await deleteWorkout(w2.id);
    expect(await liveXp("personal_record")).toBe(0);
    expect((await getDB().personal_records.toArray()).find((p) => p.type === "max_weight")!.value).toBe(60);
    expect(await liveXp("workout_done")).toBe(40);
  });

  it("a free workout with no ticked sets earns no workout XP", async () => {
    const w = await startWorkout(null, "Quick");
    await addExerciseToWorkout(w.id, "plank");
    expect(await liveSets(w.id)).toHaveLength(3);
    const r = await finishWorkout({ ...w, started_at: new Date(Date.now() - 5 * 60000).toISOString() });
    expect(r.doneSets).toBe(0);
    expect(await liveXp("workout_done")).toBe(0);
  });
});
