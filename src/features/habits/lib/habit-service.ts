import { getDB } from "@/lib/db/db";
import { detId, insert, remove, update, getCurrentUser } from "@/lib/db/repo";
import { toDateKey } from "@/lib/dates";
import type { Habit, HabitLog, HabitLogStatus, NewRow } from "@/lib/types";
import { awardXp, revokeXp } from "@/features/gamification/lib/xp-service";
import { getXpRules } from "@/features/gamification/lib/profile-rules";
import { dueToday, isLogDone } from "./habit-logic";

export type HabitInput = NewRow<Habit>;

export const HABIT_PRESETS: Array<Pick<Habit, "name" | "icon" | "color" | "goal_type" | "target_value" | "unit" | "track">> = [
  { name: "Dậy sớm", icon: "sunrise", color: "#f59e0b", goal_type: "check", target_value: 1, unit: null, track: null },
  { name: "Đọc sách", icon: "book-open", color: "#8b5cf6", goal_type: "quantity", target_value: 20, unit: "phút", track: "reading" },
  { name: "Học tiếng Anh", icon: "languages", color: "#06b6d4", goal_type: "quantity", target_value: 30, unit: "phút", track: "english" },
  { name: "Tập gym", icon: "dumbbell", color: "#ef4444", goal_type: "quantity", target_value: 45, unit: "phút", track: "gym" },
  { name: "Thiền", icon: "flower", color: "#10b981", goal_type: "quantity", target_value: 10, unit: "phút", track: null },
  { name: "Uống nước", icon: "glass-water", color: "#3b82f6", goal_type: "quantity", target_value: 8, unit: "ly", track: null },
  { name: "Học lập trình", icon: "code", color: "#6366f1", goal_type: "quantity", target_value: 60, unit: "phút", track: null },
  { name: "Lập kế hoạch ngày", icon: "list-checks", color: "#ec4899", goal_type: "check", target_value: 1, unit: null, track: null },
];

export function validateHabit(h: Partial<Habit>): "nameRequired" | null {
  if (!h.name || !h.name.trim()) return "nameRequired";
  return null;
}

export async function createHabit(input: Partial<HabitInput> & { name: string }) {
  const row: HabitInput = {
    name: input.name.trim(),
    icon: input.icon ?? "sparkles",
    color: input.color ?? "#6366f1",
    goal_type: input.goal_type ?? "check",
    target_value: input.goal_type === "quantity" ? Math.max(0.01, Number(input.target_value) || 1) : 1,
    unit: input.goal_type === "quantity" ? input.unit ?? null : null,
    track: input.track ?? null,
    frequency_type: input.frequency_type ?? "daily",
    frequency_days: input.frequency_days ?? [],
    times_per_week: input.frequency_type === "times_per_week" ? input.times_per_week ?? 3 : null,
    reminder_time: input.reminder_time ?? null,
    start_date: input.start_date ?? toDateKey(),
    archived: false,
    sort_order: input.sort_order ?? Date.now() % 1_000_000,
  };
  if (validateHabit(row)) throw new Error("nameRequired");
  return insert("habits", row);
}

export async function saveHabit(id: string, patch: Partial<HabitInput>) {
  return update("habits", id, patch);
}
export async function deleteHabit(id: string) {
  return remove("habits", id);
}

export async function habitLogId(habitId: string, date: string) {
  return detId(`hlog|${habitId}|${date}`);
}

/**
 * Write the habit's log for a day and keep XP in step:
 * reaching the target grants XP once per habit per day; dropping below takes it back.
 */
export async function setHabitLog(habit: Habit, date: string, value: number, status?: HabitLogStatus): Promise<number> {
  const db = getDB();
  const id = await habitLogId(habit.id, date);
  const existing = await db.habit_logs.get(id);
  const st: HabitLogStatus =
    status ?? (habit.goal_type === "check" ? (value > 0 ? "done" : "partial") : value >= habit.target_value ? "done" : "partial");
  const patch = { value, status: st, deleted_at: null } as Partial<HabitLog>;
  if (existing) await update("habit_logs", id, patch);
  else await insert("habit_logs", { id, habit_id: habit.id, log_date: date, value, status: st });

  const done = isLogDone(habit, { log_date: date, value, status: st });
  const rules = await getXpRules();
  let delta = done
    ? await awardXp({ type: "habit_checkin", sourceId: habit.id, date, xp: rules.habit_checkin.xp, dailyCap: rules.habit_checkin.dailyCap, meta: { name: habit.name } })
    : 0 - (await revokeXp("habit_checkin", habit.id, date));
  delta += await syncAllDoneBonus(date);
  return delta;
}

export async function toggleCheck(habit: Habit, date: string, done: boolean) {
  return setHabitLog(habit, date, done ? habit.target_value : 0);
}

export async function setHabitRest(habit: Habit, date: string, rest: boolean) {
  if (rest) return setHabitLog(habit, date, 0, "rest");
  const id = await habitLogId(habit.id, date);
  await remove("habit_logs", id);
  return syncAllDoneBonus(date);
}

/** +20 XP when every habit due that day is done; taken back if one is un-marked. */
export async function syncAllDoneBonus(date: string): Promise<number> {
  const db = getDB();
  const uid = getCurrentUser();
  const habits = (await db.habits.where("user_id").equals(uid).toArray()).filter((h) => !h.deleted_at && !h.archived);
  const logs = (await db.habit_logs.where("user_id").equals(uid).toArray()).filter((l) => !l.deleted_at);
  const due = habits.filter((h) => dueToday(h, logs.filter((l) => l.habit_id === h.id), date));
  const relevant = due.filter((h) => logs.find((l) => l.habit_id === h.id && l.log_date === date)?.status !== "rest");
  const allDone =
    relevant.length > 0 && relevant.every((h) => isLogDone(h, logs.find((l) => l.habit_id === h.id && l.log_date === date)));
  const rules = await getXpRules();
  return allDone
    ? awardXp({ type: "habit_all_done", sourceId: "all", date, xp: rules.habit_all_done.xp, dailyCap: rules.habit_all_done.dailyCap })
    : 0 - (await revokeXp("habit_all_done", "all", date));
}

export async function restDayId(date: string) {
  return detId(`rest|${date}`);
}
export async function setRestDay(date: string, on: boolean, reason: string | null = null) {
  const id = await restDayId(date);
  const existing = await getDB().rest_days.get(id);
  if (on) {
    if (existing) await update("rest_days", id, { deleted_at: null, reason });
    else await insert("rest_days", { id, date, reason });
  } else if (existing) await remove("rest_days", id);
}
