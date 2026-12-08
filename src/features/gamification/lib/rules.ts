export type XpEventType =
  | "task_done"
  | "habit_checkin"
  | "habit_all_done"
  | "focus_minutes"
  | "quest_daily"
  | "quest_weekly"
  | "quest_monthly"
  | "book_finished"
  | "workout_done"
  | "personal_record"
  | "lesson_complete"
  | "lesson_perfect"
  | "flashcard_review";

export interface XpRule {
  xp: number;
  /** Max XP per day from this event type (null = no cap). */
  dailyCap: number | null;
}

export const DEFAULT_XP_RULES: Record<XpEventType, XpRule> = {
  task_done: { xp: 10, dailyCap: 200 }, // scaled by priority, see taskXp
  habit_checkin: { xp: 10, dailyCap: null },
  habit_all_done: { xp: 20, dailyCap: 20 },
  focus_minutes: { xp: 5, dailyCap: 60 }, // per 10 minutes logged
  quest_daily: { xp: 30, dailyCap: null },
  quest_weekly: { xp: 150, dailyCap: null },
  quest_monthly: { xp: 500, dailyCap: null },
  book_finished: { xp: 100, dailyCap: null },
  workout_done: { xp: 40, dailyCap: 80 },
  personal_record: { xp: 15, dailyCap: 60 },
  lesson_complete: { xp: 20, dailyCap: null },
  lesson_perfect: { xp: 5, dailyCap: null },
  flashcard_review: { xp: 1, dailyCap: 50 },
};

export function resolveRules(overrides: Record<string, number> | null | undefined): Record<XpEventType, XpRule> {
  const out = { ...DEFAULT_XP_RULES };
  if (!overrides) return out;
  for (const key of Object.keys(out) as XpEventType[]) {
    const v = overrides[key];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1000) out[key] = { ...out[key], xp: Math.round(v) };
  }
  return out;
}

/** Priority 1 low .. 4 urgent: 5 / 10 / 15 / 20 XP with the default base of 10. */
export function taskXp(priority: number, base = DEFAULT_XP_RULES.task_done.xp): number {
  const p = Math.min(4, Math.max(1, Math.round(priority)));
  return Math.round((base * p) / 2);
}

export function focusXp(minutes: number, per10 = DEFAULT_XP_RULES.focus_minutes.xp): number {
  return Math.floor(Math.max(0, minutes) / 10) * per10;
}

/** XP actually granted after the daily cap. */
export function applyCap(base: number, usedToday: number, cap: number | null): number {
  if (cap == null) return Math.max(0, base);
  return Math.max(0, Math.min(base, cap - usedToday));
}

/** Total XP needed to reach level n is 50·n·(n−1). */
export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}
export function levelFromXp(total: number): number {
  const t = Math.max(0, total);
  let n = Math.floor((1 + Math.sqrt(1 + t / 12.5)) / 2);
  // guard against float edge cases
  while (xpForLevel(n + 1) <= t) n++;
  while (n > 1 && xpForLevel(n) > t) n--;
  return Math.max(1, n);
}
export function levelProgress(total: number) {
  const level = levelFromXp(total);
  const cur = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, into: total - cur, needed: next - cur, pct: (total - cur) / (next - cur) };
}
