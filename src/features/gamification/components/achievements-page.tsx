"use client";
import { useEffect, useMemo } from "react";
import { format } from "date-fns";
import { Flame, Lock, Snowflake, Zap } from "lucide-react";
import { Card } from "@/components/ui/card";
import { DynIcon } from "@/components/ui/icon";
import { ProgressBar } from "@/components/ui/progress-ring";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useAppData, useRows } from "@/lib/hooks/use-data";
import { useDateLocale, useT } from "@/lib/i18n";
import { usePrefs } from "@/lib/stores";
import { toDateKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Heatmap } from "@/features/habits/components/heatmap";
import { habitCheckinsIn, skillMinutes, tasksDoneIn, totalXp, activeDates } from "@/features/stats/lib/aggregate";
import { habitStreak } from "@/features/habits/lib/habit-logic";
import { recordAchievements } from "@/features/core/services";
import { ACHIEVEMENTS, unlockedCodes } from "../lib/achievements";
import { levelProgress } from "../lib/rules";
import { computeDailyStreak } from "../lib/streak";

const EVENT_LABEL: Record<string, { vi: string; en: string }> = {
  task_done: { vi: "Hoàn thành công việc", en: "Task completed" },
  habit_checkin: { vi: "Check-in thói quen", en: "Habit check-in" },
  habit_all_done: { vi: "Xong mọi thói quen", en: "All habits done" },
  focus_minutes: { vi: "Thời gian tập trung", en: "Focus time" },
  quest_daily: { vi: "Nhiệm vụ ngày", en: "Daily quest" },
  quest_weekly: { vi: "Thử thách tuần", en: "Weekly challenge" },
  quest_monthly: { vi: "Thử thách tháng", en: "Monthly challenge" },
  book_finished: { vi: "Đọc xong sách", en: "Book finished" },
  workout_done: { vi: "Hoàn thành buổi tập", en: "Workout finished" },
  personal_record: { vi: "Kỷ lục gym mới", en: "New gym record" },
  lesson_complete: { vi: "Hoàn thành bài học tiếng Anh", en: "English lesson completed" },
  lesson_perfect: { vi: "Bài học đạt 100%", en: "Perfect lesson" },
  flashcard_review: { vi: "Ôn flashcard", en: "Flashcard review" },
};

export function AchievementsPage() {
  const t = useT();
  const loc = useDateLocale();
  const locale = usePrefs((s) => s.locale);
  const data = useAppData();
  const unlockedRows = useRows("user_achievements");
  const today = toDateKey();

  const stats = useMemo(() => {
    if (!data) return null;
    const xp = totalXp(data.xpEvents);
    const streak = computeDailyStreak(activeDates(data.xpEvents), data.restDates, today);
    const habitLongest = Math.max(0, ...data.habits.map((h) => habitStreak(h, data.habitLogs.filter((l) => l.habit_id === h.id), today, data.restDates).longest));
    const m = skillMinutes(data, "1970-01-01", today);
    const byDay = new Map<string, number>();
    for (const e of data.xpEvents) byDay.set(e.event_date, (byDay.get(e.event_date) ?? 0) + e.xp);
    const max = Math.max(1, ...byDay.values());
    return {
      xp,
      streak,
      heat: new Map([...byDay].map(([d, v]) => [d, v / max])),
      raw: byDay,
      a: {
        tasksDone: tasksDoneIn(data, "1970-01-01", "9999-12-31"),
        longestStreak: streak.longest,
        longestHabitStreak: habitLongest,
        level: levelProgress(xp).level,
        totalXp: xp,
        checkins: habitCheckinsIn(data, "1970-01-01", today),
        focusMinutes: m.gym + m.reading + m.english,
      },
    };
  }, [data, today]);

  const earned = useMemo(() => (stats ? unlockedCodes(stats.a) : []), [stats]);
  useEffect(() => {
    if (earned.length) void recordAchievements(earned);
  }, [earned]);

  if (!data || !stats || !unlockedRows) return <Skeleton className="h-96 rounded-3xl" />;
  const lp = levelProgress(stats.xp);
  const when = new Map(unlockedRows.map((r) => [r.code, r.achieved_at]));
  const history = [...data.xpEvents].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-1">
        <p className="text-sm text-muted-foreground">{t("dash.level")}</p>
        <p className="text-5xl font-bold">{lp.level}</p>
        <div className="mt-4 space-y-1.5">
          <ProgressBar value={lp.pct} />
          <p className="text-xs text-muted-foreground">
            {lp.into}/{lp.needed} XP · {stats.xp.toLocaleString(locale)} XP
          </p>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-muted/60 p-2">
            <Flame className="mx-auto size-4 text-orange-500" />
            <p className="font-bold tabular-nums">{stats.streak.current}</p>
            <p className="text-[11px] text-muted-foreground">{t("dash.streak")}</p>
          </div>
          <div className="rounded-xl bg-muted/60 p-2">
            <Zap className="mx-auto size-4 text-yellow-500" />
            <p className="font-bold tabular-nums">{stats.streak.longest}</p>
            <p className="text-[11px] text-muted-foreground">{t("dash.longest")}</p>
          </div>
          <div className="rounded-xl bg-muted/60 p-2">
            <Snowflake className="mx-auto size-4 text-sky-500" />
            <p className="font-bold tabular-nums">{stats.streak.freezesAvailable}</p>
            <p className="text-[11px] text-muted-foreground">Freeze</p>
          </div>
        </div>
      </Card>

      <Card className="lg:col-span-2">
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground">{t("dash.streak")} · Heatmap</h2>
        <Heatmap values={stats.heat} label={(d) => `${d}: ${stats.raw.get(d) ?? 0} XP`} />
      </Card>

      <Card className="lg:col-span-3">
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground">
          {t("ach.badges")} · {earned.length}/{ACHIEVEMENTS.length}
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {ACHIEVEMENTS.map((a) => {
            const ok = earned.includes(a.code);
            return (
              <div key={a.code} className={cn("flex flex-col items-center gap-2 rounded-2xl border border-border p-4 text-center", !ok && "opacity-50")}>
                <span className="grid size-14 place-items-center rounded-full" style={{ background: ok ? `${a.color}22` : "var(--muted)", color: ok ? a.color : "var(--muted-foreground)" }}>
                  {ok ? <DynIcon name={a.icon} className="size-6" /> : <Lock className="size-5" />}
                </span>
                <p className="text-sm font-semibold">{a.title[locale]}</p>
                <p className="text-[11px] text-muted-foreground">{a.desc[locale]}</p>
                {ok && when.get(a.code) && <p className="text-[10px] text-muted-foreground">{format(new Date(when.get(a.code)!), "d/M/yyyy")}</p>}
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="lg:col-span-3">
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground">{t("ach.xpHistory")}</h2>
        {history.length === 0 ? (
          <EmptyState text={t("ach.noXp")} />
        ) : (
          <ul className="divide-y divide-border">
            {history.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">{EVENT_LABEL[e.event_type]?.[locale] ?? e.event_type}</span>
                  {typeof (e.meta as { title?: string; name?: string } | null)?.title === "string" || typeof (e.meta as { name?: string } | null)?.name === "string" ? (
                    <span className="ml-2 truncate text-muted-foreground">{(e.meta as { title?: string; name?: string }).title ?? (e.meta as { name?: string }).name}</span>
                  ) : null}
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className="text-xs text-muted-foreground">{format(new Date(`${e.event_date}T00:00`), "d MMM", { locale: loc })}</span>
                  <span className="font-semibold tabular-nums text-primary">+{e.xp}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
