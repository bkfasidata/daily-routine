import { dateRange, minutesBetween, periodRange, toDateKey } from "@/lib/dates";
import type { Book, Category, EnProgress, FlashcardReview, Goal, Habit, HabitLog, ReadingSession, Task, TaskOccurrence, TimeLog, XpEvent } from "@/lib/types";
import { isLogDone } from "@/features/habits/lib/habit-logic";
import { lessonsDoneIn, wordsLearnedIn } from "@/features/english/lib/stats";

export interface AppData {
  tasks: Task[];
  occurrences: TaskOccurrence[];
  habits: Habit[];
  habitLogs: HabitLog[];
  timeLogs: TimeLog[];
  xpEvents: XpEvent[];
  categories: Category[];
  goals: Goal[];
  restDates: Set<string>;
  books: Book[];
  readingSessions: ReadingSession[];
  flashcardReviews?: FlashcardReview[];
  enProgress?: EnProgress[];
}

export function xpByDay(events: XpEvent[], days: string[]): { date: string; xp: number }[] {
  const m = new Map<string, number>(days.map((d) => [d, 0]));
  for (const e of events) if (!e.deleted_at && m.has(e.event_date)) m.set(e.event_date, m.get(e.event_date)! + e.xp);
  return days.map((d) => ({ date: d, xp: m.get(d)! }));
}

export function totalXp(events: XpEvent[]) {
  return events.reduce((s, e) => (e.deleted_at ? s : s + e.xp), 0);
}

export function activeDates(events: XpEvent[]): Set<string> {
  return new Set(events.filter((e) => !e.deleted_at && e.xp >= 0).map((e) => e.event_date));
}

/** Minutes per tracked skill in [from, to] from time logs + habits that count as that skill. */
export function skillMinutes(d: Pick<AppData, "timeLogs" | "habits" | "habitLogs">, from: string, to: string) {
  const out = { gym: 0, reading: 0, english: 0 };
  for (const l of d.timeLogs) {
    if (l.deleted_at || l.log_date < from || l.log_date > to) continue;
    if (l.activity === "gym" || l.activity === "reading" || l.activity === "english") out[l.activity] += l.minutes;
  }
  const tracked = new Map(d.habits.filter((h) => h.track && h.goal_type === "quantity").map((h) => [h.id, h]));
  for (const l of d.habitLogs) {
    const h = tracked.get(l.habit_id);
    if (!h || l.deleted_at || l.log_date < from || l.log_date > to || l.status === "rest" || l.status === "skipped") continue;
    out[h.track!] += Number(l.value) || 0;
  }
  return out;
}

export function tasksDoneIn(d: Pick<AppData, "tasks" | "occurrences">, from: string, to: string): number {
  const one = d.tasks.filter((t) => !t.deleted_at && !t.rrule && t.status === "done" && t.completed_at && inRange(t.completed_at, from, to)).length;
  const occ = d.occurrences.filter((o) => !o.deleted_at && o.status === "done" && o.completed_at && inRange(o.completed_at, from, to)).length;
  return one + occ;
}
function inRange(iso: string, from: string, to: string) {
  const k = toDateKey(new Date(iso));
  return k >= from && k <= to;
}

export function habitCheckinsIn(d: Pick<AppData, "habits" | "habitLogs">, from: string, to: string): number {
  const byId = new Map(d.habits.map((h) => [h.id, h]));
  return d.habitLogs.filter((l) => {
    const h = byId.get(l.habit_id);
    return h && !l.deleted_at && l.log_date >= from && l.log_date <= to && isLogDone(h, l);
  }).length;
}

export function goalValue(goal: Goal, d: AppData, today = new Date()): { value: number; start: string; end: string } {
  const { start, end } = periodRange(goal.period, today);
  let value = 0;
  switch (goal.metric) {
    case "xp":
      value = d.xpEvents.filter((e) => !e.deleted_at && e.event_date >= start && e.event_date <= end).reduce((s, e) => s + e.xp, 0);
      break;
    case "tasks_done":
      value = tasksDoneIn(d, start, end);
      break;
    case "habit_checkins":
      value = habitCheckinsIn(d, start, end);
      break;
    case "books_finished":
      value = d.books.filter((b) => !b.deleted_at && b.status === "read" && b.finished_at && b.finished_at >= start && b.finished_at <= end).length;
      break;
    case "pages_read":
      value = d.readingSessions.filter((s) => !s.deleted_at && s.session_date >= start && s.session_date <= end).reduce((a, s) => a + s.pages, 0);
      break;
    case "words_learned":
      value = wordsLearnedIn(d.flashcardReviews ?? [], start, end);
      break;
    case "lessons_done":
      value = lessonsDoneIn(d.enProgress ?? [], start, end);
      break;
    default: {
      const m = skillMinutes(d, start, end);
      value = goal.metric === "minutes_gym" ? m.gym : goal.metric === "minutes_reading" ? m.reading : m.english;
    }
  }
  return { value, start, end };
}

/** Minutes per category from completed timed tasks + time logs in [from, to]. */
export function minutesByCategory(d: Pick<AppData, "tasks" | "occurrences" | "timeLogs" | "categories">, from: string, to: string) {
  const out = new Map<string, number>();
  const add = (cat: string | null, m: number) => out.set(cat ?? "none", (out.get(cat ?? "none") ?? 0) + m);
  for (const t of d.tasks) {
    if (t.deleted_at || t.all_day || !t.start_at || !t.end_at) continue;
    const mins = minutesBetween(t.start_at, t.end_at);
    if (!t.rrule) {
      const day = toDateKey(new Date(t.start_at));
      if (t.status === "done" && day >= from && day <= to) add(t.category_id, mins);
    } else {
      for (const o of d.occurrences)
        if (o.task_id === t.id && !o.deleted_at && o.status === "done" && o.occurrence_date >= from && o.occurrence_date <= to)
          add(t.category_id, mins);
    }
  }
  for (const l of d.timeLogs) if (!l.deleted_at && l.category_id && l.log_date >= from && l.log_date <= to) add(l.category_id, l.minutes);
  return out;
}

export { dateRange };
