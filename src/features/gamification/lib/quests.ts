import { periodRange, toDateKey } from "@/lib/dates";
import type { XpEvent } from "@/lib/types";
import { type AppData, habitCheckinsIn, skillMinutes, tasksDoneIn } from "@/features/stats/lib/aggregate";
import { dueToday, isLogDone } from "@/features/habits/lib/habit-logic";

export type QuestPeriod = "daily" | "weekly" | "monthly";
export type QuestMetric = "tasks" | "all_habits" | "xp" | "focus" | "checkins";

export interface QuestDef {
  code: string;
  period: QuestPeriod;
  metric: QuestMetric;
  target: number;
  title: { vi: string; en: string };
}

const DAILY: QuestDef[] = [
  { code: "d_tasks3", period: "daily", metric: "tasks", target: 3, title: { vi: "Hoàn thành 3 công việc", en: "Complete 3 tasks" } },
  { code: "d_habits_all", period: "daily", metric: "all_habits", target: 1, title: { vi: "Check-in mọi thói quen hôm nay", en: "Check in every habit today" } },
  { code: "d_xp100", period: "daily", metric: "xp", target: 100, title: { vi: "Kiếm 100 XP", en: "Earn 100 XP" } },
  { code: "d_focus30", period: "daily", metric: "focus", target: 30, title: { vi: "30 phút gym, đọc hoặc tiếng Anh", en: "30 min of gym, reading or English" } },
  { code: "d_tasks5", period: "daily", metric: "tasks", target: 5, title: { vi: "Hoàn thành 5 công việc", en: "Complete 5 tasks" } },
];
const WEEKLY: QuestDef[] = [
  { code: "w_tasks15", period: "weekly", metric: "tasks", target: 15, title: { vi: "Hoàn thành 15 công việc trong tuần", en: "Complete 15 tasks this week" } },
  { code: "w_checkins20", period: "weekly", metric: "checkins", target: 20, title: { vi: "20 lần check-in thói quen", en: "20 habit check-ins" } },
  { code: "w_focus180", period: "weekly", metric: "focus", target: 180, title: { vi: "180 phút gym, đọc, tiếng Anh", en: "180 min of gym, reading, English" } },
];
const MONTHLY: QuestDef[] = [
  { code: "m_xp3000", period: "monthly", metric: "xp", target: 3000, title: { vi: "Kiếm 3.000 XP trong tháng", en: "Earn 3,000 XP this month" } },
  { code: "m_tasks60", period: "monthly", metric: "tasks", target: 60, title: { vi: "Hoàn thành 60 công việc", en: "Complete 60 tasks" } },
  { code: "m_focus900", period: "monthly", metric: "focus", target: 900, title: { vi: "900 phút gym, đọc, tiếng Anh", en: "900 min of gym, reading, English" } },
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Deterministic quest selection so every device shows the same quests. */
export function questsFor(today: Date = new Date()) {
  const day = toDateKey(today);
  const wk = periodRange("week", today).start;
  const mo = periodRange("month", today).start;
  const pool = [...DAILY];
  const daily: QuestDef[] = [];
  let h = hash(day);
  while (daily.length < 3 && pool.length) {
    daily.push(pool.splice(h % pool.length, 1)[0]);
    h = hash(String(h));
  }
  return {
    daily: daily.map((q) => ({ ...q, periodKey: day })),
    weekly: { ...WEEKLY[hash(wk) % WEEKLY.length], periodKey: wk },
    monthly: { ...MONTHLY[hash(mo) % MONTHLY.length], periodKey: mo },
  };
}

export type ActiveQuest = QuestDef & { periodKey: string };

export function questProgress(q: ActiveQuest, d: AppData, today: Date = new Date()): number {
  const range =
    q.period === "daily" ? { start: toDateKey(today), end: toDateKey(today) } : periodRange(q.period === "weekly" ? "week" : "month", today);
  switch (q.metric) {
    case "tasks":
      return tasksDoneIn(d, range.start, range.end);
    case "checkins":
      return habitCheckinsIn(d, range.start, range.end);
    case "xp":
      return d.xpEvents
        .filter((e) => !e.deleted_at && !e.event_type.startsWith("quest_") && e.event_date >= range.start && e.event_date <= range.end)
        .reduce((s, e) => s + e.xp, 0);
    case "focus": {
      const m = skillMinutes(d, range.start, range.end);
      return m.gym + m.reading + m.english;
    }
    case "all_habits": {
      const day = range.start;
      const live = d.habits.filter((h) => !h.deleted_at && !h.archived);
      const due = live.filter((h) => dueToday(h, d.habitLogs.filter((l) => l.habit_id === h.id && !l.deleted_at), day));
      if (due.length === 0) return 0;
      return due.every((h) => isLogDone(h, d.habitLogs.find((l) => l.habit_id === h.id && l.log_date === day && !l.deleted_at))) ? 1 : 0;
    }
  }
}

export function isQuestClaimed(q: ActiveQuest, events: XpEvent[]): boolean {
  const type = `quest_${q.period}`;
  return events.some((e) => !e.deleted_at && e.event_type === type && e.source_id === q.code && (e.meta as { period?: string } | null)?.period === q.periodKey);
}
