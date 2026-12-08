import { RRule, rrulestr } from "rrule";
import { toDateKey } from "@/lib/dates";
import type { Task } from "@/lib/types";

export type RepeatKind = "none" | "daily" | "weekly" | "monthly" | "weekdays";

/** RRULE body (no DTSTART) for the simple repeat options offered in the UI. */
export function buildRRule(kind: RepeatKind, opts: { byDay?: number[]; until?: string | null } = {}): string | null {
  if (kind === "none") return null;
  const codes = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
  let rule: string;
  if (kind === "daily") rule = "FREQ=DAILY";
  else if (kind === "weekdays") rule = "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR";
  else if (kind === "weekly")
    rule = opts.byDay && opts.byDay.length ? `FREQ=WEEKLY;BYDAY=${opts.byDay.map((d) => codes[d]).join(",")}` : "FREQ=WEEKLY";
  else rule = "FREQ=MONTHLY";
  if (opts.until) rule += `;UNTIL=${opts.until.replace(/-/g, "")}T235959Z`;
  return rule;
}

export function parseRepeatKind(rrule: string | null): RepeatKind {
  if (!rrule) return "none";
  if (rrule.includes("FREQ=DAILY")) return "daily";
  if (rrule.includes("FREQ=MONTHLY")) return "monthly";
  if (rrule.includes("BYDAY=MO,TU,WE,TH,FR") && !rrule.includes("SA") && !rrule.includes("SU")) return "weekdays";
  if (rrule.includes("FREQ=WEEKLY")) return "weekly";
  return "none";
}

// rrule works in UTC; we feed it "floating" dates whose UTC fields equal local wall-clock fields.
function toFloating(d: Date): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()));
}
function fromFloating(d: Date): Date {
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
}

/** Anchor of a task: its start time, or its due date at 00:00. */
export function taskAnchor(task: Pick<Task, "start_at" | "due_date">): Date | null {
  if (task.start_at) return new Date(task.start_at);
  if (task.due_date) return new Date(`${task.due_date}T00:00:00`);
  return null;
}

export interface Occurrence {
  date: string; // local yyyy-MM-dd
  start: Date;
  end: Date | null;
}

/** All occurrences of a task that start inside [from, to]. */
export function expandTask(
  task: Pick<Task, "start_at" | "end_at" | "due_date" | "rrule">,
  from: Date,
  to: Date,
): Occurrence[] {
  const anchor = taskAnchor(task);
  if (!anchor) return [];
  const durationMs = task.start_at && task.end_at ? Date.parse(task.end_at) - Date.parse(task.start_at) : null;
  const make = (start: Date): Occurrence => ({
    date: toDateKey(start),
    start,
    end: durationMs != null ? new Date(start.getTime() + durationMs) : null,
  });
  if (!task.rrule) {
    return anchor >= from && anchor <= to ? [make(anchor)] : [];
  }
  try {
    const opts = RRule.parseString(task.rrule);
    opts.dtstart = toFloating(anchor);
    const rule = new RRule(opts);
    return rule.between(toFloating(from), toFloating(to), true).map((d) => make(fromFloating(d)));
  } catch {
    return [];
  }
}

export function isValidRRule(rule: string): boolean {
  try {
    rrulestr(rule);
    return true;
  } catch {
    return false;
  }
}
