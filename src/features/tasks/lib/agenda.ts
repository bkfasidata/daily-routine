import { endOfDay, startOfDay } from "date-fns";
import { fromDateKey, toDateKey } from "@/lib/dates";
import type { Task, TaskOccurrence } from "@/lib/types";
import { expandTask } from "./recurrence";

export interface AgendaItem {
  key: string;
  task: Task;
  date: string;
  start: Date | null;
  end: Date | null;
  timed: boolean;
  done: boolean;
}

export function occurrenceDone(task: Task, date: string, occs: TaskOccurrence[]): boolean {
  if (!task.rrule) return task.status === "done";
  return occs.some((o) => o.task_id === task.id && o.occurrence_date === date && o.status === "done" && !o.deleted_at);
}

/** Every task instance that falls on days in [from, to] (inclusive date keys). */
export function agenda(tasks: Task[], occs: TaskOccurrence[], from: string, to: string): AgendaItem[] {
  const a = startOfDay(fromDateKey(from));
  const b = endOfDay(fromDateKey(to));
  const out: AgendaItem[] = [];
  for (const t of tasks) {
    if (t.deleted_at) continue;
    for (const o of expandTask(t, a, b)) {
      const timed = Boolean(t.start_at) && !t.all_day;
      out.push({ key: `${t.id}:${o.date}`, task: t, date: o.date, start: timed ? o.start : null, end: timed ? o.end : null, timed, done: occurrenceDone(t, o.date, occs) });
    }
  }
  return out.sort((x, y) => (x.start?.getTime() ?? 0) - (y.start?.getTime() ?? 0) || y.task.priority - x.task.priority);
}

/** One-off tasks still open from before `today`. */
export function overdue(tasks: Task[], today = toDateKey()): Task[] {
  return tasks.filter((t) => !t.deleted_at && !t.rrule && t.status === "todo" && t.due_date && t.due_date < today);
}

/** One-off tasks without a date, or overdue ones, ticked off today (kept visible so they can be un-ticked). */
export function doneTodayUndated(tasks: Task[], today = toDateKey()): Task[] {
  return tasks.filter(
    (t) => !t.deleted_at && !t.rrule && t.status === "done" && t.completed_at && toDateKey(new Date(t.completed_at)) === today && (!t.due_date || t.due_date < today) && !t.start_at,
  );
}

/** Open tasks with no date at all. */
export function unscheduled(tasks: Task[]): Task[] {
  return tasks.filter((t) => !t.deleted_at && !t.rrule && t.status === "todo" && !t.due_date && !t.start_at);
}
