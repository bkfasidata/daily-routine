import { addDaysKey, dateRange } from "@/lib/dates";

export interface StreakResult {
  current: number;
  longest: number;
  freezesAvailable: number;
  /** Dates bridged by an automatic Streak Freeze. */
  frozenDates: string[];
}

export const FREEZE_EVERY = 7;
export const MAX_FREEZES = 3;

/**
 * Daily streak over the whole history.
 * - active day: +1, and every 7th consecutive active day earns a freeze (max 3)
 * - rest day: bridges the streak without counting
 * - missed day: uses a freeze if one is available, else the streak resets
 * - today not yet active does not break the streak (the day is not over)
 */
export function computeDailyStreak(activeDates: Iterable<string>, restDates: Iterable<string>, today: string): StreakResult {
  const active = new Set(activeDates);
  const rest = new Set(restDates);
  const sorted = [...active].filter((d) => d <= today).sort();
  if (sorted.length === 0) return { current: 0, longest: 0, freezesAvailable: 0, frozenDates: [] };

  let current = 0;
  let longest = 0;
  let freezes = 0;
  let frozen: string[] = [];
  for (const d of dateRange(sorted[0], today)) {
    if (active.has(d)) {
      current++;
      if (current % FREEZE_EVERY === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
      longest = Math.max(longest, current);
    } else if (rest.has(d)) {
      // bridge
    } else if (d === today) {
      // day in progress
    } else if (freezes > 0 && current > 0) {
      freezes--;
      frozen.push(d);
    } else {
      current = 0;
      frozen = [];
    }
  }
  return { current, longest, freezesAvailable: freezes, frozenDates: frozen };
}

export { addDaysKey };
