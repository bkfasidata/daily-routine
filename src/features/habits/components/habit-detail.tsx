"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Archive, ArchiveRestore, ArrowLeft, CalendarOff, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { DynIcon } from "@/components/ui/icon";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useAppData } from "@/lib/hooks/use-data";
import { useDateLocale, useT } from "@/lib/i18n";
import { addDaysKey, dateRange, toDateKey } from "@/lib/dates";
import { completionRate, habitStreak, isScheduled, logIntensity } from "../lib/habit-logic";
import { saveHabit, setHabitRest } from "../lib/habit-service";
import { HabitCheck } from "./habit-check";
import { HabitForm } from "./habit-form";
import { Heatmap } from "./heatmap";
import { frequencyLabel } from "./habits-page";

export function HabitDetail({ id }: { id: string }) {
  const t = useT();
  const loc = useDateLocale();
  const data = useAppData();
  const [edit, setEdit] = useState(false);
  const today = toDateKey();
  const habit = data?.habits.find((h) => h.id === id);
  const logs = useMemo(() => (data ? data.habitLogs.filter((l) => l.habit_id === id) : []), [data, id]);
  const dow = useMemo(() => [0, 1, 2, 3, 4, 5, 6].map((d) => format(new Date(2026, 1, d + 1), "EEE", { locale: loc })), [loc]);

  if (!data) return <Skeleton className="h-96 rounded-3xl" />;
  if (!habit)
    return (
      <EmptyState
        text="404"
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/habits">{t("nav.habits")}</Link>
          </Button>
        }
      />
    );

  const st = habitStreak(habit, logs, today, data.restDates);
  const r30 = completionRate(habit, logs, addDaysKey(today, -29), today, data.restDates);
  const rAll = completionRate(habit, logs, habit.start_date, today, data.restDates);
  const values = new Map(logs.map((l) => [l.log_date, logIntensity(habit, l)]));
  const todayLog = logs.find((l) => l.log_date === today);
  const recent = dateRange(addDaysKey(today, -13), today).reverse().filter((d) => isScheduled(habit, d));

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link href="/habits" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("nav.habits")}
      </Link>
      <Card className="flex flex-wrap items-center gap-4">
        <span className="grid size-14 place-items-center rounded-2xl" style={{ background: `${habit.color}22`, color: habit.color }}>
          <DynIcon name={habit.icon} className="size-7" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold">{habit.name}</h1>
          <p className="text-sm text-muted-foreground">
            {frequencyLabel(habit, t, dow)}
            {habit.goal_type === "quantity" ? ` · ${habit.target_value} ${habit.unit ?? ""}` : ""}
            {habit.reminder_time ? ` · ⏰ ${habit.reminder_time.slice(0, 5)}` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setEdit(true)}>
            <Pencil /> {t("common.edit")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => saveHabit(habit.id, { archived: !habit.archived })}>
            {habit.archived ? <ArchiveRestore /> : <Archive />} {habit.archived ? t("habit.unarchive") : t("habit.archive")}
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { label: t("habit.current"), value: `${st.current} ${st.unit === "week" ? t("common.weeks") : t("common.days")}` },
          { label: t("habit.longest"), value: `${st.longest}` },
          { label: t("habit.rate30"), value: `${Math.round(r30 * 100)}%` },
          { label: t("habit.rateAll"), value: `${Math.round(rAll * 100)}%` },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{s.value}</p>
          </Card>
        ))}
      </div>

      {!habit.archived && isScheduled(habit, today) && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-64 flex-1">
            <HabitCheck habit={habit} date={today} log={todayLog} />
          </div>
          <Button variant={todayLog?.status === "rest" ? "default" : "outline"} onClick={() => setHabitRest(habit, today, todayLog?.status !== "rest")}>
            <CalendarOff /> {t("habit.markRest")}
          </Button>
        </div>
      )}

      <Card>
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground">{t("habit.history")}</h2>
        <Heatmap values={values} color={habit.color} />
      </Card>

      <Card>
        <h2 className="mb-2 text-sm font-semibold text-muted-foreground">14 {t("common.days")}</h2>
        <div className="space-y-1">
          {recent.map((d) => (
            <div key={d} className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-xs capitalize text-muted-foreground">{format(new Date(`${d}T00:00`), "EEE d/M", { locale: loc })}</span>
              <div className="flex-1">
                <HabitCheck compact habit={habit} date={d} log={logs.find((l) => l.log_date === d)} />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Dialog open={edit} onOpenChange={setEdit} title={t("habit.edit")}>
        <HabitForm habit={habit} onDone={() => setEdit(false)} />
      </Dialog>
    </div>
  );
}
