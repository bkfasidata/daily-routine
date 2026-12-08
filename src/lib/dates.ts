import { addDays, format, parseISO, startOfMonth, startOfWeek, startOfYear, endOfWeek, endOfMonth, endOfYear } from "date-fns";

/** Local calendar date as yyyy-MM-dd. */
export function toDateKey(d: Date = new Date()): string {
  return format(d, "yyyy-MM-dd");
}
export function fromDateKey(key: string): Date {
  return parseISO(key);
}
export function addDaysKey(key: string, n: number): string {
  return toDateKey(addDays(fromDateKey(key), n));
}
export function dayOfWeek(key: string): number {
  return fromDateKey(key).getDay();
}
/** Inclusive list of date keys from start to end. */
export function dateRange(start: string, end: string): string[] {
  const out: string[] = [];
  let cur = start;
  let guard = 0;
  while (cur <= end && guard++ < 4000) {
    out.push(cur);
    cur = addDaysKey(cur, 1);
  }
  return out;
}
export function lastNDays(n: number, today = toDateKey()): string[] {
  return dateRange(addDaysKey(today, -(n - 1)), today);
}
/** Monday-based by default. */
export function weekKey(key: string, weekStartsOn: 0 | 1 = 1): string {
  return toDateKey(startOfWeek(fromDateKey(key), { weekStartsOn }));
}

export function periodRange(period: "week" | "month" | "year", today = new Date(), weekStartsOn: 0 | 1 = 1) {
  if (period === "week")
    return { start: toDateKey(startOfWeek(today, { weekStartsOn })), end: toDateKey(endOfWeek(today, { weekStartsOn })) };
  if (period === "month") return { start: toDateKey(startOfMonth(today)), end: toDateKey(endOfMonth(today)) };
  return { start: toDateKey(startOfYear(today)), end: toDateKey(endOfYear(today)) };
}

export function minutesBetween(startIso: string | null, endIso: string | null): number {
  if (!startIso || !endIso) return 0;
  return Math.max(0, Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60000));
}
