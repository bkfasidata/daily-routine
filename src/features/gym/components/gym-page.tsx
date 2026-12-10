"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Activity, CalendarDays, Check, Dumbbell, Play, Trophy, Zap } from "lucide-react";
import { BentoCard } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useProfile } from "@/lib/hooks/use-data";
import { useDateLocale, useT } from "@/lib/i18n";
import { addDaysKey, dayOfWeek, toDateKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { muscleRecovery, setVolume, workoutMinutes } from "../lib/gym-logic";
import { startWorkout } from "../lib/gym-service";
import { MuscleMap, recoveryColor } from "./muscle-map";
import { GymTabs, useExercises, useGymData } from "./shared";

export function GymPage() {
  const t = useT();
  const loc = useDateLocale();
  const router = useRouter();
  const data = useGymData();
  const ex = useExercises();
  const profile = useProfile();
  const [busy, setBusy] = useState(false);
  const today = toDateKey();
  const weekStart = profile?.week_start ?? 1;

  const view = useMemo(() => {
    if (!data || !ex) return null;
    const offset = (dayOfWeek(today) - weekStart + 7) % 7;
    const first = addDaysKey(today, -offset);
    const days = Array.from({ length: 7 }, (_, i) => addDaysKey(first, i));
    const finished = data.workouts.filter((w) => w.ended_at).sort((a, b) => b.started_at.localeCompare(a.started_at));
    const statsOf = (wid: string) => {
      const s = data.sets.filter((x) => x.workout_id === wid && x.done);
      return { sets: s.length, volume: s.reduce((a, x) => a + setVolume(x), 0) };
    };
    const weekWorkouts = finished.filter((w) => w.workout_date >= days[0] && w.workout_date <= days[6]);
    const recovery = muscleRecovery(data.sets, data.workouts, (id) => ex.byId.get(id));
    const best1rm = data.prs.filter((p) => p.type === "est_1rm").sort((a, b) => b.achieved_at.localeCompare(a.achieved_at));
    return {
      days,
      active: data.workouts.find((w) => !w.ended_at),
      todayPlans: data.plans.filter((p) => p.weekdays.includes(dayOfWeek(today))),
      recent: finished.slice(0, 8).map((w) => ({ w, ...statsOf(w.id) })),
      week: {
        count: weekWorkouts.length,
        minutes: weekWorkouts.reduce((a, w) => a + workoutMinutes(w), 0),
        volume: weekWorkouts.reduce((a, w) => a + statsOf(w.id).volume, 0),
      },
      recovery,
      best1rm,
    };
  }, [data, ex, today, weekStart]);

  if (!view || !data || !ex) return <Skeleton className="h-96 rounded-3xl" />;

  async function start(planId: string | null) {
    setBusy(true);
    try {
      const w = await startWorkout(planId, planId ? "" : t("gym.untitled"));
      router.push(`/gym/workout?id=${w.id}`);
    } finally {
      setBusy(false);
    }
  }

  const fill = Object.fromEntries(view.recovery.filter((m) => m.lastAt).map((m) => [m.muscle, recoveryColor(m.recovery)]));

  return (
    <div className="space-y-4">
      <GymTabs />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-6 lg:grid-cols-12">
        <BentoCard className="col-span-2 md:col-span-6 lg:col-span-7" title={t("gym.today")} icon={<Dumbbell className="text-red-500" />}>
          {view.active ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-red-500/10 p-4">
              <span className="relative flex size-3">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex size-3 rounded-full bg-red-500" />
              </span>
              <div className="flex-1">
                <p className="font-semibold">{view.active.title || t("gym.untitled")}</p>
                <p className="text-xs text-muted-foreground">
                  {t("gym.active")} · {workoutMinutes(view.active)} {t("common.min")}
                </p>
              </div>
              <Button asChild>
                <Link href={`/gym/workout?id=${view.active.id}`}>
                  <Play /> {t("gym.resume")}
                </Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {view.todayPlans.length === 0 && <p className="text-sm text-muted-foreground">{t("gym.noPlanToday")}</p>}
              {view.todayPlans.map((p) => (
                <div key={p.id} className="flex items-center gap-3 rounded-2xl border border-border p-3">
                  <span className="size-3 rounded-full" style={{ background: p.color }} />
                  <span className="flex-1 font-medium">{p.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {data.items.filter((i) => i.template_id === p.id).length} {t("gym.library").toLowerCase()}
                  </span>
                  <Button size="sm" disabled={busy} onClick={() => start(p.id)}>
                    <Play /> {t("gym.startWorkout")}
                  </Button>
                </div>
              ))}
              <Button variant="outline" className="w-full" disabled={busy} onClick={() => start(null)}>
                <Play /> {t("gym.startEmpty")}
              </Button>
            </div>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              { v: view.week.count, l: t("gym.workoutsWeek") },
              { v: view.week.minutes, l: t("common.minutes") },
              { v: Math.round(view.week.volume).toLocaleString(), l: `${t("gym.volume")} (kg)` },
            ].map((x) => (
              <div key={x.l} className="rounded-2xl bg-muted/50 p-2">
                <p className="text-xl font-bold tabular-nums">{x.v}</p>
                <p className="text-[11px] text-muted-foreground">{x.l}</p>
              </div>
            ))}
          </div>
        </BentoCard>

        <BentoCard className="col-span-2 md:col-span-6 lg:col-span-5" delay={0.05} title={t("gym.recovery")} icon={<Activity />}>
          <div className="flex items-center gap-3">
            <MuscleMap fill={fill} className="h-40 shrink-0" />
            <ul className="min-w-0 flex-1 space-y-1 text-xs">
              {view.recovery
                .filter((m) => m.muscle !== "cardio")
                .sort((a, b) => a.recovery - b.recovery)
                .slice(0, 6)
                .map((m) => (
                  <li key={m.muscle} className="flex items-center gap-2">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: m.lastAt ? recoveryColor(m.recovery) : "var(--muted)" }} />
                    <span className="flex-1 truncate">{t(`gym.muscles.${m.muscle}`)}</span>
                    <span className="tabular-nums text-muted-foreground">{m.lastAt ? `${Math.round(m.recovery * 100)}%` : t("gym.never")}</span>
                  </li>
                ))}
            </ul>
          </div>
        </BentoCard>

        <BentoCard className="col-span-2 md:col-span-6 lg:col-span-12" delay={0.1} title={t("gym.weekSchedule")} icon={<CalendarDays />}>
          <div className="grid grid-cols-7 gap-1.5">
            {view.days.map((d) => {
              const plans = data.plans.filter((p) => p.weekdays.includes(dayOfWeek(d)));
              const done = data.workouts.filter((w) => w.ended_at && w.workout_date === d);
              return (
                <div key={d} className={cn("min-h-24 rounded-2xl border p-1.5 text-center", d === today ? "border-primary bg-primary/5" : "border-border")}>
                  <p className="text-[11px] uppercase text-muted-foreground">{format(new Date(`${d}T00:00`), "EEE", { locale: loc })}</p>
                  <p className="text-sm font-semibold">{format(new Date(`${d}T00:00`), "d")}</p>
                  <div className="mt-1 space-y-1">
                    {plans.map((p) => (
                      <p key={p.id} className="truncate rounded-md px-1 py-0.5 text-[10px] font-medium text-white" style={{ background: p.color }} title={p.name}>
                        {p.name}
                      </p>
                    ))}
                    {done.map((w) => (
                      <Link key={w.id} href={`/gym/workout?id=${w.id}`} className="flex items-center justify-center gap-0.5 text-[10px] text-emerald-600">
                        <Check className="size-3" /> {workoutMinutes(w)}′
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </BentoCard>

        <BentoCard className="col-span-2 md:col-span-3 lg:col-span-7" delay={0.15} title={t("gym.recentWorkouts")} icon={<Zap />}>
          {view.recent.length === 0 ? (
            <EmptyState text={t("gym.noWorkouts")} />
          ) : (
            <ul className="divide-y divide-border">
              {view.recent.map(({ w, sets, volume }) => (
                <li key={w.id}>
                  <Link href={`/gym/workout?id=${w.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80" data-testid="recent-workout">
                    <span className="w-20 shrink-0 text-xs text-muted-foreground">{format(new Date(w.started_at), "EEE d/M", { locale: loc })}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{w.title || t("gym.untitled")}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {workoutMinutes(w)}′ · {sets} {t("gym.sets").toLowerCase()} · {Math.round(volume).toLocaleString()} kg
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </BentoCard>

        <BentoCard className="col-span-2 md:col-span-3 lg:col-span-5" delay={0.2} title={t("gym.prs")} icon={<Trophy className="text-amber-500" />}>
          {view.best1rm.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("gym.noPrs")}</p>
          ) : (
            <ul className="space-y-1">
              {view.best1rm.slice(0, 8).map((p) => (
                <li key={p.id}>
                  <Link href={`/gym/exercises/detail?id=${encodeURIComponent(p.exercise_id)}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                    <span className="flex-1 truncate">{ex.byId.get(p.exercise_id)?.name ?? t("gym.unknownExercise")}</span>
                    <span className="font-semibold tabular-nums">{p.value} kg</span>
                    <span className="text-[11px] text-muted-foreground">1RM</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-muted-foreground">{t("gym.epleyHint")}</p>
        </BentoCard>
      </div>
    </div>
  );
}
