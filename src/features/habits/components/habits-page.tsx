"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Archive, CalendarOff, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DynIcon } from "@/components/ui/icon";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useAppData, useRows } from "@/lib/hooks/use-data";
import { useDateLocale, useT } from "@/lib/i18n";
import { addDaysKey, lastNDays, toDateKey } from "@/lib/dates";
import { useUi } from "@/lib/stores";
import { cn } from "@/lib/utils";
import type { Habit, HabitLog } from "@/lib/types";
import { notifyXp } from "@/components/app/xp-toast";
import { completionRate, habitStreak, isLogDone, isScheduled, logIntensity } from "../lib/habit-logic";
import { setHabitLog, setRestDay, toggleCheck } from "../lib/habit-service";
import { HabitCheck } from "./habit-check";

export function frequencyLabel(h: Habit, t: ReturnType<typeof useT>, dow: string[]) {
  if (h.frequency_type === "daily") return t("habit.daily");
  if (h.frequency_type === "times_per_week") return `${h.times_per_week} ${t("habit.perWeek")}`;
  return h.frequency_days.map((d) => dow[d]).join(", ");
}

function WeekStrip({ habit, logs, today }: { habit: Habit; logs: HabitLog[]; today: string }) {
  const loc = useDateLocale();
  const days = lastNDays(7, today);
  return (
    <div className="grid grid-cols-7 gap-1">
      {days.map((d) => {
        const log = logs.find((l) => l.log_date === d);
        const v = logIntensity(habit, log);
        const sched = isScheduled(habit, d);
        const done = isLogDone(habit, log);
        return (
          <button
            key={d}
            title={d}
            disabled={!sched && !log}
            onClick={async () => {
              if (habit.goal_type === "check") notifyXp(await toggleCheck(habit, d, !done));
              else notifyXp(await setHabitLog(habit, d, done ? 0 : habit.target_value));
            }}
            className={cn("flex flex-col items-center gap-1 rounded-lg py-1 text-[10px] text-muted-foreground disabled:opacity-30", d === today && "font-semibold text-foreground")}
          >
            {format(new Date(`${d}T00:00`), "EEEEE", { locale: loc })}
            <span
              className={cn("size-6 rounded-md border", log?.status === "rest" && "border-dashed")}
              style={v > 0 ? { background: habit.color, opacity: 0.3 + 0.7 * v, borderColor: "transparent" } : undefined}
            />
          </button>
        );
      })}
    </div>
  );
}

export function HabitsPage() {
  const t = useT();
  const loc = useDateLocale();
  const data = useAppData();
  const restRows = useRows("rest_days");
  const openQuick = useUi((s) => s.openQuickAdd);
  const [showArchived, setShowArchived] = useState(false);
  const [restDate, setRestDate] = useState(addDaysKey(toDateKey(), 1));
  const today = toDateKey();
  const dow = useMemo(() => [0, 1, 2, 3, 4, 5, 6].map((d) => format(new Date(2026, 1, d + 1), "EEE", { locale: loc })), [loc]);

  if (!data || !restRows) return <Skeleton className="h-96 rounded-3xl" />;
  const habits = data.habits.filter((h) => h.archived === showArchived).sort((a, b) => a.sort_order - b.sort_order);
  const isRestToday = data.restDates.has(today);
  const upcomingRest = restRows.filter((r) => r.date >= today).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-xl bg-muted p-1 text-sm">
          <button onClick={() => setShowArchived(false)} className={cn("rounded-lg px-3 py-1.5", !showArchived && "bg-card font-medium shadow-sm")}>
            {t("nav.habits")}
          </button>
          <button onClick={() => setShowArchived(true)} className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5", showArchived && "bg-card font-medium shadow-sm")}>
            <Archive className="size-3.5" /> {t("habit.archived")}
          </button>
        </div>
        <div className="flex gap-2">
          <Button variant={isRestToday ? "default" : "outline"} onClick={() => setRestDay(today, !isRestToday)}>
            <CalendarOff /> {t("habit.markRest")}
          </Button>
          <Button onClick={() => openQuick("habit")}>
            <Plus /> {t("habit.new")}
          </Button>
        </div>
      </div>

      {habits.length === 0 ? (
        <EmptyState text={showArchived ? "—" : t("habit.empty")} action={!showArchived && <Button size="sm" onClick={() => openQuick("habit")}><Plus /> {t("habit.new")}</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {habits.map((h) => {
            const logs = data.habitLogs.filter((l) => l.habit_id === h.id);
            const st = habitStreak(h, logs, today, data.restDates);
            const rate = completionRate(h, logs, addDaysKey(today, -29), today, data.restDates);
            return (
              <Card key={h.id} className="flex flex-col gap-4">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 place-items-center rounded-2xl" style={{ background: `${h.color}22`, color: h.color }}>
                    <DynIcon name={h.icon} className="size-5" />
                  </span>
                  <Link href={`/habits/detail?id=${h.id}`} className="min-w-0 flex-1">
                    <h3 className="truncate font-semibold">{h.name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {frequencyLabel(h, t, dow)}
                      {h.goal_type === "quantity" ? ` · ${h.target_value} ${h.unit ?? ""}` : ""}
                    </p>
                  </Link>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-muted/60 p-2">
                    <p className="text-lg font-bold tabular-nums">🔥 {st.current}</p>
                    <p className="text-[11px] text-muted-foreground">{t("habit.current")}</p>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-2">
                    <p className="text-lg font-bold tabular-nums">{st.longest}</p>
                    <p className="text-[11px] text-muted-foreground">{t("habit.longest")}</p>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-2">
                    <p className="text-lg font-bold tabular-nums">{Math.round(rate * 100)}%</p>
                    <p className="text-[11px] text-muted-foreground">{t("habit.rate30")}</p>
                  </div>
                </div>
                <WeekStrip habit={h} logs={logs} today={today} />
                {!h.archived && isScheduled(h, today) && <HabitCheck habit={h} date={today} log={logs.find((l) => l.log_date === today)} />}
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <CalendarOff className="size-4" /> {t("habit.restDays")}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">{t("habit.restHint")}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Input type="date" className="w-44" value={restDate} min={today} onChange={(e) => setRestDate(e.target.value)} />
          <Button variant="outline" onClick={() => restDate && setRestDay(restDate, true)}>
            <Plus /> {t("habit.addRest")}
          </Button>
        </div>
        {upcomingRest.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {upcomingRest.map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded-full border border-border py-1 pl-3 pr-1 text-xs">
                {format(new Date(`${r.date}T00:00`), "EEE d/M", { locale: loc })}
                <button aria-label={t("common.delete")} onClick={() => setRestDay(r.date, false)} className="rounded-full p-1 hover:bg-muted">
                  <Trash2 className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
