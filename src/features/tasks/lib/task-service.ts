import { getDB } from "@/lib/db/db";
import { detId, insert, remove, update, getCurrentUser } from "@/lib/db/repo";
import { toDateKey } from "@/lib/dates";
import type { NewRow, Task, TaskOccurrence } from "@/lib/types";
import { awardXp, revokeXp } from "@/features/gamification/lib/xp-service";
import { taskXp } from "@/features/gamification/lib/rules";
import { getXpRules } from "@/features/gamification/lib/profile-rules";

export type TaskInput = NewRow<Task>;

export function validateTask(t: Partial<Task>): "titleRequired" | "endBeforeStart" | null {
  if (!t.title || !t.title.trim()) return "titleRequired";
  if (t.start_at && t.end_at && Date.parse(t.end_at) < Date.parse(t.start_at)) return "endBeforeStart";
  return null;
}

export async function createTask(input: Partial<TaskInput> & { title: string }): Promise<Task> {
  const row: TaskInput = {
    title: input.title.trim(),
    description: input.description ?? null,
    category_id: input.category_id ?? null,
    priority: input.priority ?? 2,
    status: "todo",
    due_date: input.due_date ?? (input.start_at ? toDateKey(new Date(input.start_at)) : null),
    start_at: input.start_at ?? null,
    end_at: input.end_at ?? null,
    all_day: input.all_day ?? false,
    rrule: input.rrule ?? null,
    reminder_minutes: input.reminder_minutes ?? null,
    completed_at: null,
    google_event_id: null,
  };
  const err = validateTask(row);
  if (err) throw new Error(err);
  return insert("tasks", row);
}

export async function saveTask(id: string, patch: Partial<TaskInput>) {
  const next = { ...patch };
  if (next.start_at) next.due_date = toDateKey(new Date(next.start_at));
  return update("tasks", id, next);
}

export async function deleteTask(id: string) {
  return remove("tasks", id);
}

/** Move/resize from the calendar. Recurring tasks shift the whole series. */
export async function rescheduleTask(task: Task, newStart: Date, newEnd: Date | null, allDay: boolean) {
  const duration = task.start_at && task.end_at ? Date.parse(task.end_at) - Date.parse(task.start_at) : null;
  const end = newEnd ?? (duration != null ? new Date(newStart.getTime() + duration) : null);
  return saveTask(task.id, { start_at: newStart.toISOString(), end_at: end ? end.toISOString() : null, all_day: allDay });
}

export async function occurrenceId(taskId: string, date: string) {
  return detId(`occ|${taskId}|${date}`);
}

/**
 * Toggle completion. One-off tasks: XP once for the life of the task.
 * Recurring tasks: XP once per occurrence date.
 * Returns XP gained (positive) or taken back (negative).
 */
export async function setTaskDone(task: Task, done: boolean, occurrenceDate?: string): Promise<number> {
  const rules = await getXpRules();
  const today = toDateKey();
  if (task.rrule) {
    const date = occurrenceDate ?? today;
    const id = await occurrenceId(task.id, date);
    const existing = await getDB().task_occurrences.get(id);
    const patch: Partial<TaskOccurrence> = { status: done ? "done" : "todo", completed_at: done ? new Date().toISOString() : null, deleted_at: null };
    if (existing) await update("task_occurrences", id, patch);
    else await insert("task_occurrences", { id, task_id: task.id, occurrence_date: date, status: patch.status!, completed_at: patch.completed_at ?? null });
    const source = `${task.id}:${date}`;
    return done
      ? awardXp({ type: "task_done", sourceId: source, date: today, keyDate: date, xp: taskXp(task.priority, rules.task_done.xp), dailyCap: rules.task_done.dailyCap, meta: { title: task.title } })
      : 0 - (await revokeXp("task_done", source, date));
  }
  await update("tasks", task.id, { status: done ? "done" : "todo", completed_at: done ? new Date().toISOString() : null });
  return done
    ? awardXp({ type: "task_done", sourceId: task.id, date: today, keyDate: "once", xp: taskXp(task.priority, rules.task_done.xp), dailyCap: rules.task_done.dailyCap, meta: { title: task.title } })
    : 0 - (await revokeXp("task_done", task.id, "once"));
}

export function currentUser() {
  return getCurrentUser();
}
