import type { MuscleGroup, PrType, Workout, WorkoutSet } from "@/lib/types";

/** Estimated one-rep max (Epley): w · (1 + reps/30); a single is the weight itself. */
export function epley1RM(weight: number, reps: number): number {
  if (!(weight > 0) || !(reps > 0)) return 0;
  if (reps === 1) return round1(weight);
  return round1(weight * (1 + reps / 30));
}

export const round1 = (n: number) => Math.round(n * 10) / 10;

export function setVolume(s: Pick<WorkoutSet, "reps" | "weight_kg">) {
  return Math.max(0, s.reps) * Math.max(0, s.weight_kg);
}

export function workoutMinutes(w: Pick<Workout, "started_at" | "ended_at">, now = new Date()): number {
  const end = w.ended_at ? new Date(w.ended_at) : now;
  return Math.max(0, Math.round((end.getTime() - new Date(w.started_at).getTime()) / 60000));
}

export interface Best {
  type: PrType;
  value: number;
  set_id: string | null;
  workout_id: string;
  date: string;
}

/**
 * Best values per exercise from completed sets of finished workouts.
 * max_weight needs ≥1 rep; max_volume is the total of one exercise inside one workout.
 */
export function bestsByExercise(sets: WorkoutSet[], workouts: Workout[]): Map<string, Map<PrType, Best>> {
  const wById = new Map(workouts.filter((w) => !w.deleted_at && w.ended_at).map((w) => [w.id, w]));
  const out = new Map<string, Map<PrType, Best>>();
  const volume = new Map<string, { v: number; w: Workout; ex: string }>();
  const put = (ex: string, b: Best) => {
    const m = out.get(ex) ?? new Map<PrType, Best>();
    const cur = m.get(b.type);
    // strictly greater wins; on ties the earlier date keeps the record
    if (!cur || b.value > cur.value || (b.value === cur.value && b.date < cur.date)) m.set(b.type, b);
    out.set(ex, m);
  };
  for (const s of sets) {
    const w = wById.get(s.workout_id);
    if (!w || s.deleted_at || !s.done || s.reps <= 0) continue;
    if (s.weight_kg > 0) {
      put(s.exercise_id, { type: "max_weight", value: round1(s.weight_kg), set_id: s.id, workout_id: w.id, date: w.workout_date });
      put(s.exercise_id, { type: "est_1rm", value: epley1RM(s.weight_kg, s.reps), set_id: s.id, workout_id: w.id, date: w.workout_date });
    }
    put(s.exercise_id, { type: "max_reps", value: s.reps, set_id: s.id, workout_id: w.id, date: w.workout_date });
    const key = `${w.id}|${s.exercise_id}`;
    const v = volume.get(key) ?? { v: 0, w, ex: s.exercise_id };
    v.v += setVolume(s);
    volume.set(key, v);
  }
  for (const { v, w, ex } of volume.values())
    if (v > 0) put(ex, { type: "max_volume", value: round1(v), set_id: null, workout_id: w.id, date: w.workout_date });
  return out;
}

/** Hours a muscle needs after a hard session (bigger groups recover slower). */
export const RECOVERY_HOURS: Record<MuscleGroup, number> = {
  chest: 72, back: 72, quads: 72, hamstrings: 72, glutes: 72,
  shoulders: 48, biceps: 48, triceps: 48, forearms: 36, abs: 36, calves: 48, cardio: 24,
};

export interface MuscleStatus {
  muscle: MuscleGroup;
  lastAt: string | null;
  sets7d: number;
  /** 0..1, 1 = fully recovered (or never trained) */
  recovery: number;
}

/**
 * Recovery per muscle from completed sets. Primary muscles count a full set, secondary ones half.
 * More sets in the last session stretch the recovery window a little (up to +50%).
 */
export function muscleRecovery(
  sets: WorkoutSet[],
  workouts: Workout[],
  muscleOf: (exerciseId: string) => { muscle: MuscleGroup; secondary: MuscleGroup[] } | undefined,
  now = new Date(),
): MuscleStatus[] {
  const wById = new Map(workouts.filter((w) => !w.deleted_at).map((w) => [w.id, w]));
  const weekAgo = now.getTime() - 7 * 86400_000;
  // load and latest time per (muscle, workout); the most recent workout decides recovery
  const perWorkout = new Map<string, { m: MuscleGroup; t: number; load: number }>();
  const week = new Map<MuscleGroup, number>();
  for (const s of sets) {
    if (s.deleted_at || !s.done) continue;
    const w = wById.get(s.workout_id);
    const info = muscleOf(s.exercise_id);
    if (!w || !info) continue;
    const t = new Date(s.completed_at ?? w.ended_at ?? w.started_at).getTime();
    if (t > now.getTime()) continue;
    const add = (m: MuscleGroup, weight: number) => {
      if (t >= weekAgo) week.set(m, (week.get(m) ?? 0) + weight);
      const key = `${m}|${w.id}`;
      const cur = perWorkout.get(key) ?? { m, t, load: 0 };
      perWorkout.set(key, { m, t: Math.max(cur.t, t), load: cur.load + weight });
    };
    add(info.muscle, 1);
    for (const m of info.secondary) if (m !== info.muscle) add(m, 0.5);
  }
  const last = new Map<MuscleGroup, { t: number; load: number }>();
  for (const v of perWorkout.values()) {
    const cur = last.get(v.m);
    if (!cur || v.t > cur.t) last.set(v.m, { t: v.t, load: v.load });
  }
  const MUSCLE_LIST = Object.keys(RECOVERY_HOURS) as MuscleGroup[];
  return MUSCLE_LIST.map((m) => {
    const l = last.get(m);
    if (!l) return { muscle: m, lastAt: null, sets7d: week.get(m) ?? 0, recovery: 1 };
    const need = RECOVERY_HOURS[m] * (1 + Math.min(0.5, Math.max(0, l.load - 6) / 12));
    const hours = (now.getTime() - l.t) / 3600_000;
    return { muscle: m, lastAt: new Date(l.t).toISOString(), sets7d: round1(week.get(m) ?? 0), recovery: Math.max(0, Math.min(1, hours / need)) };
  });
}

/** Per workout date: best estimated 1RM and total volume of one exercise (for the strength chart). */
export function strengthSeries(exerciseId: string, sets: WorkoutSet[], workouts: Workout[]) {
  const wById = new Map(workouts.filter((w) => !w.deleted_at && w.ended_at).map((w) => [w.id, w]));
  const byDate = new Map<string, { date: string; e1rm: number; volume: number; maxWeight: number; reps: number }>();
  for (const s of sets) {
    if (s.deleted_at || !s.done || s.exercise_id !== exerciseId) continue;
    const w = wById.get(s.workout_id);
    if (!w) continue;
    const d = byDate.get(w.workout_date) ?? { date: w.workout_date, e1rm: 0, volume: 0, maxWeight: 0, reps: 0 };
    d.e1rm = Math.max(d.e1rm, epley1RM(s.weight_kg, s.reps));
    d.maxWeight = Math.max(d.maxWeight, s.weight_kg);
    d.reps = Math.max(d.reps, s.reps);
    d.volume = round1(d.volume + setVolume(s));
    byDate.set(w.workout_date, d);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** The most recent completed sets of an exercise (to pre-fill the next session). */
export function lastPerformance(exerciseId: string, sets: WorkoutSet[], workouts: Workout[], excludeWorkout?: string): WorkoutSet[] {
  const wById = new Map(workouts.filter((w) => !w.deleted_at).map((w) => [w.id, w]));
  const candidates = sets.filter((s) => !s.deleted_at && s.done && s.exercise_id === exerciseId && s.workout_id !== excludeWorkout && wById.has(s.workout_id));
  if (!candidates.length) return [];
  const latest = candidates.reduce((a, b) => (wById.get(a.workout_id)!.started_at >= wById.get(b.workout_id)!.started_at ? a : b));
  return candidates.filter((s) => s.workout_id === latest.workout_id).sort((a, b) => a.set_no - b.set_no);
}

export function formatRest(sec: number) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
