import { dateRange, dayOfWeek, weekKey, addDaysKey } from "@/lib/dates";
import type { Habit, HabitLog } from "@/lib/types";

type HabitLike = Pick<Habit, "frequency_type" | "frequency_days" | "times_per_week" | "start_date" | "goal_type" | "target_value">;
type LogLike = Pick<HabitLog, "log_date" | "value" | "status">;

export function isScheduled(h: HabitLike, date: string): boolean {
  if (date < h.start_date) return false;
  if (h.frequency_type === "weekdays") return h.frequency_days.includes(dayOfWeek(date));
  return true;
}

export function isLogDone(h: Pick<HabitLike, "goal_type" | "target_value">, log: LogLike | undefined): boolean {
  if (!log) return false;
  if (log.status === "done") return true;
  return h.goal_type === "quantity" && log.value >= h.target_value;
}

/** 0..1 intensity for the heatmap. */
export function logIntensity(h: Pick<HabitLike, "goal_type" | "target_value">, log: LogLike | undefined): number {
  if (!log || log.status === "skipped" || log.status === "rest") return 0;
  if (isLogDone(h, log)) return 1;
  if (h.goal_type === "quantity") return Math.min(1, Math.max(0, log.value / h.target_value));
  return 0;
}

export interface HabitStreak {
  current: number;
  longest: number;
  unit: "day" | "week";
}

function indexLogs(logs: LogLike[]) {
  const m = new Map<string, LogLike>();
  for (const l of logs) m.set(l.log_date, l);
  return m;
}

/**
 * Streak by the habit's own frequency.
 * daily/weekdays: consecutive scheduled days done; rest days (global or the habit's "rest" log) bridge it.
 * times_per_week: consecutive weeks reaching the weekly target; the current week only counts once reached.
 */
export function habitStreak(h: HabitLike, logs: LogLike[], today: string, restDates: Set<string> = new Set()): HabitStreak {
  const byDate = indexLogs(logs);
  if (today < h.start_date) return { current: 0, longest: 0, unit: h.frequency_type === "times_per_week" ? "week" : "day" };

  if (h.frequency_type === "times_per_week") {
    const need = h.times_per_week ?? 1;
    const counts = new Map<string, number>();
    for (const d of dateRange(h.start_date, today)) {
      const wk = weekKey(d);
      if (!counts.has(wk)) counts.set(wk, 0);
      if (isLogDone(h, byDate.get(d))) counts.set(wk, counts.get(wk)! + 1);
    }
    const thisWeek = weekKey(today);
    let cur = 0;
    let longest = 0;
    for (const [wk, c] of [...counts.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (c >= need) cur++;
      else if (wk !== thisWeek) cur = 0;
      longest = Math.max(longest, cur);
    }
    return { current: cur, longest, unit: "week" };
  }

  let cur = 0;
  let longest = 0;
  for (const d of dateRange(h.start_date, today)) {
    if (!isScheduled(h, d)) continue;
    const log = byDate.get(d);
    if (isLogDone(h, log)) {
      cur++;
      longest = Math.max(longest, cur);
    } else if (restDates.has(d) || log?.status === "rest") {
      // protected day
    } else if (d === today) {
      // still time today
    } else {
      cur = 0;
    }
  }
  return { current: cur, longest, unit: "day" };
}

/** Share of scheduled (non-rest) days done in [from, to]. */
export function completionRate(h: HabitLike, logs: LogLike[], from: string, to: string, restDates: Set<string> = new Set()): number {
  const start = from < h.start_date ? h.start_date : from;
  if (start > to) return 0;
  const byDate = indexLogs(logs);
  if (h.frequency_type === "times_per_week") {
    const need = h.times_per_week ?? 1;
    const days = dateRange(start, to);
    const done = days.filter((d) => isLogDone(h, byDate.get(d))).length;
    const weeks = Math.max(1, days.length / 7);
    return Math.min(1, done / (weeks * need));
  }
  let scheduled = 0;
  let done = 0;
  for (const d of dateRange(start, to)) {
    if (!isScheduled(h, d)) continue;
    const log = byDate.get(d);
    if (restDates.has(d) || log?.status === "rest") continue;
    scheduled++;
    if (isLogDone(h, log)) done++;
  }
  return scheduled === 0 ? 0 : done / scheduled;
}

/** Habits that are due on a given day (times_per_week habits are due until the weekly target is met). */
export function dueToday(h: HabitLike, logs: LogLike[], today: string): boolean {
  if (!isScheduled(h, today)) return false;
  if (h.frequency_type !== "times_per_week") return true;
  const wkStart = weekKey(today);
  const byDate = indexLogs(logs);
  let done = 0;
  for (let d = wkStart; d < today; d = addDaysKey(d, 1)) if (isLogDone(h, byDate.get(d))) done++;
  return done < (h.times_per_week ?? 1) || isLogDone(h, byDate.get(today));
}
