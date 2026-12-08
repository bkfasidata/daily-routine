import { getDB } from "@/lib/db/db";
import { detId, getCurrentUser, insert, remove, update } from "@/lib/db/repo";
import { toDateKey } from "@/lib/dates";
import type { Equipment, MuscleGroup, NewRow, PrType, TemplateExercise, Workout, WorkoutSet } from "@/lib/types";
import { awardXp, revokeXp } from "@/features/gamification/lib/xp-service";
import { getXpRules } from "@/features/gamification/lib/profile-rules";
import { focusXp } from "@/features/gamification/lib/rules";
import { bestsByExercise, lastPerformance, workoutMinutes } from "./gym-logic";
import { LIB_BY_ID } from "./library";

const live = <T extends { deleted_at: string | null; user_id: string }>(rows: T[]) => rows.filter((r) => !r.deleted_at && r.user_id === getCurrentUser());

// ---------- custom exercises ----------
export interface ExerciseInput {
  name: string;
  muscle_group: MuscleGroup;
  secondary_muscles: MuscleGroup[];
  equipment: Equipment;
  image_url: string | null;
  instructions: string | null;
}
export async function saveExercise(id: string | null, data: ExerciseInput) {
  const name = data.name.trim();
  if (!name) throw new Error("name");
  const row = { ...data, name: name.slice(0, 120), secondary_muscles: data.secondary_muscles.filter((m) => m !== data.muscle_group), is_custom: true };
  return id ? update("exercises", id, row) : insert("exercises", row);
}
export const deleteExercise = (id: string) => remove("exercises", id);

// ---------- plans ----------
export interface PlanItemInput {
  id?: string;
  exercise_id: string;
  target_sets: number;
  target_reps: number;
  target_weight: number | null;
  rest_sec: number;
}
const clampInt = (v: number, lo: number, hi: number, dflt: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : dflt);

export async function savePlan(id: string | null, data: { name: string; weekdays: number[]; color: string; notes: string | null }, items: PlanItemInput[]) {
  const name = data.name.trim();
  if (!name) throw new Error("name");
  const weekdays = [...new Set(data.weekdays.filter((d) => d >= 0 && d <= 6))].sort();
  const plan = id
    ? (await update("workout_templates", id, { name, weekdays, color: data.color, notes: data.notes }))!
    : await insert("workout_templates", { name, weekdays, color: data.color, notes: data.notes, sort_order: Date.now() % 1_000_000 });
  const existing = live(await getDB().template_exercises.where("template_id").equals(plan.id).toArray());
  const keep = new Set(items.map((i) => i.id).filter(Boolean));
  for (const e of existing) if (!keep.has(e.id)) await remove("template_exercises", e.id);
  for (const [i, it] of items.entries()) {
    const row: Partial<NewRow<TemplateExercise>> = {
      template_id: plan.id,
      exercise_id: it.exercise_id,
      sort_order: i,
      target_sets: clampInt(it.target_sets, 1, 20, 3),
      target_reps: clampInt(it.target_reps, 1, 100, 10),
      target_weight: it.target_weight != null && it.target_weight >= 0 ? Math.min(1000, it.target_weight) : null,
      rest_sec: clampInt(it.rest_sec, 0, 900, 90),
    };
    if (it.id && existing.some((e) => e.id === it.id)) await update("template_exercises", it.id, row);
    else await insert("template_exercises", row as NewRow<TemplateExercise>);
  }
  return plan;
}
export async function deletePlan(id: string) {
  for (const e of await getDB().template_exercises.where("template_id").equals(id).toArray()) if (!e.deleted_at) await remove("template_exercises", e.id);
  return remove("workout_templates", id);
}

// ---------- workouts ----------
export async function activeWorkout(): Promise<Workout | undefined> {
  return live(await getDB().workouts.toArray()).find((w) => !w.ended_at);
}

async function allSetsAndWorkouts() {
  const db = getDB();
  return { sets: live(await db.workout_sets.toArray()), workouts: live(await db.workouts.toArray()) };
}

/** Pre-fill sets: plan targets, but last session's weights/reps when the exercise was done before. */
async function prefillSets(workoutId: string, exerciseId: string, order: number, count: number, reps: number, weight: number | null, rest: number) {
  const { sets, workouts } = await allSetsAndWorkouts();
  const prev = lastPerformance(exerciseId, sets, workouts, workoutId);
  for (let i = 0; i < count; i++) {
    const p = prev[i] ?? prev[prev.length - 1];
    await insert("workout_sets", {
      workout_id: workoutId,
      exercise_id: exerciseId,
      exercise_order: order,
      set_no: i + 1,
      reps: p?.reps ?? reps,
      weight_kg: weight ?? p?.weight_kg ?? 0,
      rest_sec: rest,
      rpe: null,
      done: false,
      completed_at: null,
    });
  }
}

/** Only one workout runs at a time: starting again returns the running one. */
export async function startWorkout(templateId: string | null, title = ""): Promise<Workout> {
  const running = await activeWorkout();
  if (running) return running;
  const now = new Date();
  const db = getDB();
  const plan = templateId ? await db.workout_templates.get(templateId) : undefined;
  const w = await insert("workouts", {
    template_id: plan?.id ?? null,
    title: plan?.name ?? title,
    workout_date: toDateKey(now),
    started_at: now.toISOString(),
    ended_at: null,
    notes: null,
  });
  if (plan) {
    const items = live(await db.template_exercises.where("template_id").equals(plan.id).toArray()).sort((a, b) => a.sort_order - b.sort_order);
    for (const [i, it] of items.entries()) await prefillSets(w.id, it.exercise_id, i, it.target_sets, it.target_reps, it.target_weight, it.rest_sec);
  }
  return w;
}

export async function addExerciseToWorkout(workoutId: string, exerciseId: string) {
  const sets = live(await getDB().workout_sets.where("workout_id").equals(workoutId).toArray());
  const order = sets.reduce((m, s) => Math.max(m, s.exercise_order + 1), 0);
  const cardio = LIB_BY_ID.get(exerciseId)?.muscle === "cardio";
  await prefillSets(workoutId, exerciseId, order, cardio ? 1 : 3, cardio ? 20 : 10, null, cardio ? 0 : 90);
}

export async function addSet(workoutId: string, exerciseId: string) {
  const sets = live(await getDB().workout_sets.where("workout_id").equals(workoutId).toArray()).filter((s) => s.exercise_id === exerciseId);
  const last = sets.sort((a, b) => b.set_no - a.set_no)[0];
  return insert("workout_sets", {
    workout_id: workoutId,
    exercise_id: exerciseId,
    exercise_order: last?.exercise_order ?? 0,
    set_no: (last?.set_no ?? 0) + 1,
    reps: last?.reps ?? 10,
    weight_kg: last?.weight_kg ?? 0,
    rest_sec: last?.rest_sec ?? 90,
    rpe: null,
    done: false,
    completed_at: null,
  });
}

export async function updateSet(set: WorkoutSet, patch: Partial<Pick<WorkoutSet, "reps" | "weight_kg" | "rest_sec" | "rpe" | "done">>) {
  const p = { ...patch };
  if (p.reps != null) p.reps = clampInt(p.reps, 0, 200, 0);
  if (p.weight_kg != null) p.weight_kg = Number.isFinite(p.weight_kg) ? Math.min(1000, Math.max(0, Math.round(p.weight_kg * 100) / 100)) : 0;
  if (p.done !== undefined) (p as Partial<WorkoutSet>).completed_at = p.done ? new Date().toISOString() : null;
  const row = await update("workout_sets", set.id, p);
  // carry a new weight/reps down to the following, not-yet-done sets that still had the old value
  const later = live(await getDB().workout_sets.where("workout_id").equals(set.workout_id).toArray()).filter(
    (s) => s.exercise_id === set.exercise_id && s.set_no > set.set_no && !s.done,
  );
  for (const s of later) {
    const q: Partial<WorkoutSet> = {};
    if (p.weight_kg != null && p.weight_kg !== set.weight_kg && s.weight_kg === set.weight_kg) q.weight_kg = p.weight_kg;
    if (p.reps != null && p.reps !== set.reps && s.reps === set.reps) q.reps = p.reps;
    if (Object.keys(q).length) await update("workout_sets", s.id, q);
  }
  const w = await getDB().workouts.get(set.workout_id);
  if (w?.ended_at) await syncRecords([set.exercise_id]); // editing history keeps PRs honest
  return row;
}

export async function deleteSet(id: string) {
  const s = await getDB().workout_sets.get(id);
  await remove("workout_sets", id);
  const w = s ? await getDB().workouts.get(s.workout_id) : undefined;
  if (s && w?.ended_at) await syncRecords([s.exercise_id]);
}

export async function removeExerciseFromWorkout(workoutId: string, exerciseId: string) {
  const sets = live(await getDB().workout_sets.where("workout_id").equals(workoutId).toArray()).filter((s) => s.exercise_id === exerciseId);
  for (const s of sets) await remove("workout_sets", s.id);
  const w = await getDB().workouts.get(workoutId);
  if (w?.ended_at) await syncRecords([exerciseId]);
}

export interface NewRecord {
  exercise_id: string;
  type: PrType;
  value: number;
  previous: number | null;
}

/**
 * Make personal_records match the history for these exercises.
 * Returns the records that improved (or appeared) and came from `fromWorkout`.
 */
export async function syncRecords(exerciseIds: string[], fromWorkout?: string): Promise<NewRecord[]> {
  const db = getDB();
  const { sets, workouts } = await allSetsAndWorkouts();
  const bests = bestsByExercise(sets, workouts);
  const improved: NewRecord[] = [];
  for (const ex of new Set(exerciseIds)) {
    for (const type of ["max_weight", "est_1rm", "max_reps", "max_volume"] as PrType[]) {
      const id = await detId(`pr|${ex}|${type}`);
      const cur = await db.personal_records.get(id);
      const best = bests.get(ex)?.get(type);
      if (!best) {
        if (cur && !cur.deleted_at) await remove("personal_records", id);
        continue;
      }
      const row = { exercise_id: ex, type, value: best.value, achieved_at: best.date, set_id: best.set_id, workout_id: best.workout_id };
      const prevValue = cur && !cur.deleted_at ? cur.value : null;
      if (cur) {
        if (cur.deleted_at || cur.value !== row.value || cur.workout_id !== row.workout_id || cur.set_id !== row.set_id) await update("personal_records", id, { ...row, deleted_at: null });
      } else await insert("personal_records", { id, ...row });
      if (fromWorkout && best.workout_id === fromWorkout && (prevValue == null || best.value > prevValue)) improved.push({ exercise_id: ex, type, value: best.value, previous: prevValue });
    }
  }
  return improved;
}

/**
 * Finish: duration goes to the time log as gym minutes (focus XP), the workout earns its XP once,
 * and every new best (except the very first time an exercise is logged) earns PR XP.
 */
export async function finishWorkout(w: Workout, now = new Date()) {
  const db = getDB();
  const ended = w.ended_at ?? now.toISOString();
  await update("workouts", w.id, { ended_at: ended });
  const done = { ...w, ended_at: ended };
  const sets = live(await db.workout_sets.where("workout_id").equals(w.id).toArray());
  const doneSets = sets.filter((s) => s.done);
  const rules = await getXpRules();
  let gained = 0;

  const minutes = Math.min(600, workoutMinutes(done));
  const existingLog = (await db.time_logs.filter((x) => x.source_type === "workout" && x.source_id === w.id && !x.deleted_at).toArray())[0];
  if (minutes > 0 && !existingLog) {
    const log = await insert("time_logs", {
      activity: "gym",
      category_id: null,
      log_date: w.workout_date,
      minutes,
      note: w.title || null,
      source_type: "workout",
      source_id: w.id,
    });
    const xp = focusXp(minutes, rules.focus_minutes.xp);
    if (xp > 0) gained += await awardXp({ type: "focus_minutes", sourceId: log.id, date: w.workout_date, xp, dailyCap: rules.focus_minutes.dailyCap });
  }
  if (doneSets.length > 0)
    gained += await awardXp({ type: "workout_done", sourceId: w.id, date: w.workout_date, keyDate: "once", xp: rules.workout_done.xp, dailyCap: rules.workout_done.dailyCap });

  const records = await syncRecords(doneSets.map((s) => s.exercise_id), w.id);
  const beaten = records.filter((r) => r.previous != null);
  for (const r of beaten)
    gained += await awardXp({
      type: "personal_record",
      sourceId: `${w.id}|${r.exercise_id}|${r.type}`,
      date: w.workout_date,
      keyDate: "once",
      xp: rules.personal_record.xp,
      dailyCap: rules.personal_record.dailyCap,
      meta: { exercise: r.exercise_id, value: r.value },
    });
  return { gained, records: beaten, minutes, doneSets: doneSets.length };
}

export async function saveWorkoutNotes(id: string, notes: string) {
  return update("workouts", id, { notes: notes.trim() || null });
}

/** Delete a workout and everything it earned (time log, XP); records are recomputed from what is left. */
export async function deleteWorkout(id: string) {
  const db = getDB();
  const w = await db.workouts.get(id);
  if (!w) return;
  const sets = live(await db.workout_sets.where("workout_id").equals(id).toArray());
  for (const s of sets) await remove("workout_sets", s.id);
  for (const l of await db.time_logs.filter((x) => x.source_type === "workout" && x.source_id === id && !x.deleted_at).toArray()) {
    await remove("time_logs", l.id);
    await revokeXp("focus_minutes", l.id, l.log_date);
  }
  await revokeXp("workout_done", id, "once");
  const prEvents = await db.xp_events.filter((e) => e.event_type === "personal_record" && e.source_id.startsWith(`${id}|`) && !e.deleted_at).toArray();
  for (const e of prEvents) await revokeXp("personal_record", e.source_id, "once");
  await remove("workouts", id);
  await syncRecords(sets.map((s) => s.exercise_id));
}
