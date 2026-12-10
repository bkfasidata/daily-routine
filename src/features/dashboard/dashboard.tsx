"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BookOpen, CalendarClock, Dumbbell, Flame, Gift, Languages, Leaf, ListTodo, Plus, Repeat, Snowflake, StickyNote, Target, Timer, Trash2, Trophy, Zap } from "lucide-react";
import { BentoCard } from "@/components/ui/card";
import { Branch, ZenStones } from "@/components/ui/botanical";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ProgressBar, ProgressRing } from "@/components/ui/progress-ring";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useAppData, useProfile } from "@/lib/hooks/use-data";
import { useDateLocale, useT } from "@/lib/i18n";
import { lastNDays, toDateKey } from "@/lib/dates";
import { usePrefs, useSession, useUi } from "@/lib/stores";
import { cn } from "@/lib/utils";
import { progressPct } from "@/features/reading/lib/reading-logic";
import { agenda, doneTodayUndated, overdue, unscheduled } from "@/features/tasks/lib/agenda";
import { TaskRow } from "@/features/tasks/components/task-row";
import { HabitCheck } from "@/features/habits/components/habit-check";
import { dueToday, habitStreak, isLogDone } from "@/features/habits/lib/habit-logic";
import { activeDates, goalValue, skillMinutes, totalXp, xpByDay } from "@/features/stats/lib/aggregate";
import { computeDailyStreak } from "@/features/gamification/lib/streak";
import { levelProgress } from "@/features/gamification/lib/rules";
import { isQuestClaimed, questProgress, questsFor, type ActiveQuest } from "@/features/gamification/lib/quests";
import { claimQuest, deleteGoal } from "@/features/core/services";
import { GoalForm } from "@/components/app/forms";
import { notifyXp } from "@/components/app/xp-toast";

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

function DashboardSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-6 lg:grid-cols-12" aria-busy="true">
      {["md:col-span-6 lg:col-span-6", "md:col-span-3 lg:col-span-3", "md:col-span-3 lg:col-span-3", "md:col-span-3 lg:col-span-4", "md:col-span-3 lg:col-span-4", "md:col-span-6 lg:col-span-4", "md:col-span-6 lg:col-span-8"].map((cls, i) => (
        <Skeleton key={i} className={cn("h-44 rounded-3xl", cls)} />
      ))}
    </div>
  );
}

// LifeUp's own short reflections, one per day
const QUOTES = {
  vi: [
    "Mỗi ngày tiến một bước nhỏ, rồi một ngày bạn sẽ thấy mình đã đi rất xa.",
    "Không cần hoàn hảo, chỉ cần đều đặn.",
    "Hít một hơi thật sâu. Việc quan trọng nhất là việc ngay trước mắt.",
    "Thói quen tốt được xây bằng những lần bạn làm dù chưa muốn.",
    "Nghỉ ngơi cũng là một phần của tiến bộ.",
    "Hôm nay chỉ cần tốt hơn hôm qua một chút.",
    "Tâm tĩnh thì việc rõ.",
  ],
  en: [
    "Small steps every day add up to a long way.",
    "You don't need to be perfect, only consistent.",
    "Take a deep breath. The most important task is the one in front of you.",
    "Good habits are built on the days you show up anyway.",
    "Rest is part of progress too.",
    "Today, just be a little better than yesterday.",
    "A calm mind sees the next step clearly.",
  ],
};

export function Dashboard() {
  const t = useT();
  const loc = useDateLocale();
  const locale = usePrefs((s) => s.locale);
  const email = useSession((s) => s.email);
  const profile = useProfile();
  const data = useAppData();
  const openQuick = useUi((s) => s.openQuickAdd);
  const now = useNow();
  const today = toDateKey(now);
  const dayIndex = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
  const [range, setRange] = useState<7 | 30>(7);
  const [goalOpen, setGoalOpen] = useState(false);

  const computed = useMemo(() => {
    if (!data) return null;
    const todays = agenda(data.tasks, data.occurrences, today, today);
    const timed = todays.filter((a) => a.timed);
    const untimed = todays.filter((a) => !a.timed);
    const late = overdue(data.tasks, today);
    const inbox = unscheduled(data.tasks).slice(0, 8);
    const doneUndated = doneTodayUndated(data.tasks, today);
    const liveHabits = data.habits.filter((h) => !h.archived).sort((a, b) => a.sort_order - b.sort_order);
    const logsOf = (id: string) => data.habitLogs.filter((l) => l.habit_id === id);
    const habitsDue = liveHabits.filter((h) => dueToday(h, logsOf(h.id), today));
    const habitsDone = habitsDue.filter((h) => isLogDone(h, data.habitLogs.find((l) => l.habit_id === h.id && l.log_date === today)));
    const total = todays.length + habitsDue.length + doneUndated.length;
    const done = todays.filter((a) => a.done).length + habitsDone.length + doneUndated.length;
    const xpTotal = totalXp(data.xpEvents);
    const streak = computeDailyStreak(activeDates(data.xpEvents), data.restDates, today);
    const minutes = skillMinutes(data, today, today);
    const chart = xpByDay(data.xpEvents, lastNDays(range, today));
    const quests = questsFor(now);
    const habitStreaks = new Map(liveHabits.map((h) => [h.id, habitStreak(h, logsOf(h.id), today, data.restDates).current]));
    return { timed, untimed, late, inbox, doneUndated, habitsDue, habitStreaks, total, done, xpTotal, streak, minutes, chart, quests };
  }, [data, today, range, now]);

  if (!data || !computed) return <DashboardSkeleton />;
  const c = computed;
  const hour = now.getHours();
  const greet = hour < 5 ? t("greet.night") : hour < 12 ? t("greet.morning") : hour < 18 ? t("greet.afternoon") : t("greet.evening");
  const name = profile?.display_name || email?.split("@")[0] || "";
  const lp = levelProgress(c.xpTotal);
  const catById = new Map(data.categories.map((x) => [x.id, x]));
  const pct = c.total ? c.done / c.total : 0;
  const allQuests: ActiveQuest[] = [...c.quests.daily, c.quests.weekly, c.quests.monthly];

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-6 lg:grid-cols-12">
      {/* greeting */}
      <BentoCard className="relative col-span-2 overflow-hidden border-transparent! bg-stone-soft shadow-none! md:col-span-6 lg:col-span-6" delay={0}>
        <ZenStones className="pointer-events-none absolute -right-1 top-2 h-20 opacity-90 sm:right-4 sm:top-3 sm:h-26" />
        <p className="relative text-sm capitalize text-muted-foreground">{format(now, "EEEE, d MMMM yyyy", { locale: loc })}</p>
        <div className="relative flex items-end justify-between gap-3 pr-24 sm:pr-40">
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
            {greet}
            {name ? `, ${name}` : ""}
          </h1>
        </div>
        <p className="relative mt-1 flex items-center gap-1.5 text-muted-foreground">
          {t("dash.tagline")} <Leaf className="size-4 text-sage" />
          <span className="ml-1 font-semibold tabular-nums">· {format(now, "HH:mm")}</span>
        </p>
        <div className="relative mt-5 grid grid-cols-4 gap-2 sm:gap-3">
          {(
            [
              { k: "task", icon: ListTodo, bg: "bg-lavender", fg: "text-lavender-fg" },
              { k: "note", icon: StickyNote, bg: "bg-sky-soft", fg: "text-sky-fg" },
              { k: "habit", icon: Repeat, bg: "bg-sage-soft", fg: "text-sage-fg" },
              { k: "time", icon: Timer, bg: "bg-peach", fg: "text-peach-fg" },
            ] as const
          ).map(({ k, icon: I, bg, fg }) => (
            <button key={k} onClick={() => openQuick(k)} className={cn("flex flex-col items-center gap-2 rounded-2xl px-1 py-3 text-xs font-medium transition hover:brightness-[0.97] active:scale-[0.97] sm:text-sm", bg)}>
              <I className={cn("size-6", fg)} strokeWidth={1.75} />
              <span className="truncate">{t(`quick.${k}`)}</span>
            </button>
          ))}
        </div>
      </BentoCard>

      {/* daily goal */}
      <BentoCard className="col-span-1 items-center justify-center border-transparent! bg-sage-soft p-4 shadow-none! sm:p-5 md:col-span-3 lg:col-span-3" delay={0.04} title={t("dash.dailyGoal")} icon={<Target />}>
        <div className="flex flex-1 flex-col items-center justify-center gap-2">
          <ProgressRing value={pct} size={112} stroke={11} label={t("dash.dailyGoal")}>
            <div>
              <p className="text-3xl font-bold tabular-nums">{Math.round(pct * 100)}%</p>
              <p className="text-xs text-muted-foreground">
                {c.done}/{c.total}
              </p>
            </div>
          </ProgressRing>
          <p className="text-xs text-muted-foreground">{t("dash.dailyGoalHint")}</p>
        </div>
      </BentoCard>

      {/* streak */}
      <BentoCard className="col-span-1 border-transparent! bg-peach p-4 shadow-none! sm:p-5 md:col-span-3 lg:col-span-3" delay={0.08} title={t("dash.streak")} icon={<Flame className="text-peach-fg" />}>
        <div className="flex flex-1 flex-col justify-between gap-3">
          <p className="text-4xl font-bold tabular-nums sm:text-5xl">
            {c.streak.current}
            <span className="ml-1 text-base font-medium text-muted-foreground">{t("common.days")}</span>
          </p>
          <div className="space-y-1.5 text-sm">
            <p className="flex justify-between">
              <span className="text-muted-foreground">{t("dash.longest")}</span>
              <span className="font-semibold tabular-nums">{c.streak.longest}</span>
            </p>
            <p className="flex justify-between">
              <span className="flex items-center gap-1 text-muted-foreground">
                <Snowflake className="size-3.5 text-sky-500" /> {t("dash.freezes")}
              </span>
              <span className="font-semibold tabular-nums">{c.streak.freezesAvailable}/3</span>
            </p>
          </div>
        </div>
      </BentoCard>

      {/* schedule */}
      <BentoCard className="col-span-2 md:col-span-3 lg:col-span-4 lg:row-span-2" delay={0.12} title={t("dash.schedule")} icon={<CalendarClock />} action={<Link href="/calendar" className="text-xs text-primary">{t("nav.calendar")} →</Link>}>
        {c.timed.length === 0 ? (
          <EmptyState text={t("dash.noSchedule")} action={<Button size="sm" variant="outline" onClick={() => openQuick("task")}><Plus /> {t("common.add")}</Button>} />
        ) : (
          <ol className="relative space-y-1 border-l border-border pl-3">
            {c.timed.map((a) => {
              const cat = a.task.category_id ? catById.get(a.task.category_id) : undefined;
              const isNow = a.start && a.end && now >= a.start && now <= a.end;
              return (
                <li key={a.key} className="relative">
                  <span className={cn("absolute -left-[17px] top-4 size-2.5 rounded-full ring-4 ring-card", isNow && "animate-pulse")} style={{ background: cat?.color ?? "var(--primary)" }} />
                  <ul>
                    <TaskRow task={a.task} date={a.date} done={a.done} start={a.start} end={a.end} category={cat} />
                  </ul>
                </li>
              );
            })}
          </ol>
        )}
      </BentoCard>

      {/* todo */}
      <BentoCard className="col-span-2 md:col-span-3 lg:col-span-4 lg:row-span-2" delay={0.16} title={t("dash.todo")} icon={<ListTodo />} action={<Link href="/tasks" className="text-xs text-primary">{t("nav.tasks")} →</Link>}>
        {c.untimed.length + c.late.length + c.inbox.length + c.doneUndated.length === 0 ? (
          <EmptyState text={t("dash.noTodo")} action={<Button size="sm" variant="outline" onClick={() => openQuick("task")}><Plus /> {t("common.add")}</Button>} />
        ) : (
          <ul className="space-y-0.5">
            {c.late.map((task) => (
              <TaskRow key={task.id} task={task} done={false} category={task.category_id ? catById.get(task.category_id) : undefined} showDate />
            ))}
            {c.untimed.map((a) => (
              <TaskRow key={a.key} task={a.task} date={a.date} done={a.done} category={a.task.category_id ? catById.get(a.task.category_id) : undefined} />
            ))}
            {c.inbox.map((task) => (
              <TaskRow key={task.id} task={task} done={false} category={task.category_id ? catById.get(task.category_id) : undefined} />
            ))}
            {c.doneUndated.map((task) => (
              <TaskRow key={task.id} task={task} done category={task.category_id ? catById.get(task.category_id) : undefined} />
            ))}
          </ul>
        )}
      </BentoCard>

      {/* XP + level */}
      <BentoCard className="col-span-2 md:col-span-2 lg:col-span-4" delay={0.2} title={t("dash.totalXp")} icon={<Zap className="text-yellow-500" />}>
        <div className="flex items-end justify-between">
          <p className="text-4xl font-bold tabular-nums">{c.xpTotal.toLocaleString(locale)}</p>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
            {t("dash.level")} {lp.level}
          </span>
        </div>
        <div className="mt-4 space-y-1.5">
          <ProgressBar value={lp.pct} />
          <p className="text-xs text-muted-foreground">
            {lp.needed - lp.into} XP {t("dash.toNext")}
          </p>
        </div>
      </BentoCard>

      {/* time today */}
      <BentoCard className="col-span-2 md:col-span-2 lg:col-span-4" delay={0.24} title={t("dash.time")} icon={<Timer />} action={<button className="text-xs text-primary" onClick={() => openQuick("time")}>+ {t("quick.time")}</button>}>
        <div className="grid grid-cols-3 gap-2">
          {[
            { k: "gym", v: c.minutes.gym, icon: Dumbbell, color: "#ef4444" },
            { k: "reading", v: c.minutes.reading, icon: BookOpen, color: "#8b5cf6" },
            { k: "english", v: c.minutes.english, icon: Languages, color: "#06b6d4" },
          ].map(({ k, v, icon: I, color }) => (
            <div key={k} className="rounded-2xl p-3" style={{ background: `${color}14` }}>
              <I className="size-4" style={{ color }} />
              <p className="mt-2 text-2xl font-bold tabular-nums">{v}</p>
              <p className="text-xs text-muted-foreground">{t("common.minutes")}</p>
              <p className="truncate text-xs font-medium">{t(`dash.${k}` as "dash.gym")}</p>
            </div>
          ))}
        </div>
        {(() => {
          const cur = data.books.filter((b) => b.status === "reading").sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
          if (!cur) return null;
          const pct = Math.round(progressPct(cur) * 100);
          return (
            <Link href={`/reading/${cur.id}`} className="mt-3 flex items-center gap-3 rounded-2xl border border-border p-2.5 text-sm hover:bg-muted">
              <BookOpen className="size-4 shrink-0 text-violet-500" />
              <span className="min-w-0 flex-1 truncate">{cur.title}</span>
              <span className="w-16"><ProgressBar value={pct / 100} color="#8b5cf6" /></span>
              <span className="text-xs tabular-nums text-muted-foreground">{pct}%</span>
            </Link>
          );
        })()}
      </BentoCard>

      {/* habits today */}
      <BentoCard className="col-span-2 md:col-span-2 lg:col-span-4" delay={0.28} title={t("dash.habitsToday")} icon={<Repeat />} action={<Link href="/habits" className="text-xs text-primary">{t("nav.habits")} →</Link>}>
        {c.habitsDue.length === 0 ? (
          <EmptyState text={t("dash.noHabits")} action={<Button size="sm" variant="outline" onClick={() => openQuick("habit")}><Plus /> {t("common.add")}</Button>} />
        ) : (
          <div className="max-h-72 space-y-0.5 overflow-y-auto">
            {c.habitsDue.map((h) => (
              <HabitCheck key={h.id} compact habit={h} date={today} streak={c.habitStreaks.get(h.id)} log={data.habitLogs.find((l) => l.habit_id === h.id && l.log_date === today)} />
            ))}
          </div>
        )}
      </BentoCard>

      {/* activity chart */}
      <BentoCard
        className="col-span-2 md:col-span-6 lg:col-span-8"
        delay={0.32}
        title={range === 7 ? t("dash.activity7") : t("dash.activity30")}
        icon={<Zap />}
        action={
          <div className="flex rounded-xl bg-muted p-1 text-xs">
            {([7, 30] as const).map((r) => (
              <button key={r} onClick={() => setRange(r)} className={cn("rounded-lg px-2.5 py-1", range === r ? "bg-card font-semibold shadow-sm" : "text-muted-foreground")}>
                {r} {t("common.days")}
              </button>
            ))}
          </div>
        }
      >
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={c.chart.map((d) => ({ ...d, label: format(new Date(`${d.date}T00:00`), range === 7 ? "EEE" : "d/M", { locale: loc }) }))} margin={{ left: -20, right: 4, top: 8 }}>
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="var(--muted-foreground)" interval={range === 7 ? 0 : 4} />
              <YAxis tickLine={false} axisLine={false} fontSize={11} stroke="var(--muted-foreground)" allowDecimals={false} />
              <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} formatter={(v) => [`${v} XP`, ""]} />
              <Bar dataKey="xp" fill="var(--primary)" radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </BentoCard>

      {/* goals */}
      <BentoCard className="col-span-2 md:col-span-3 lg:col-span-4" delay={0.36} title={t("dash.goals")} icon={<Target />} action={<button className="text-xs text-primary" onClick={() => setGoalOpen(true)}>+ {t("dash.addGoal")}</button>}>
        {data.goals.length === 0 ? (
          <EmptyState text={t("dash.noGoals")} action={<Button size="sm" variant="outline" onClick={() => setGoalOpen(true)}><Plus /> {t("dash.addGoal")}</Button>} />
        ) : (
          <ul className="space-y-3">
            {(["week", "month", "year"] as const).flatMap((p) =>
              data.goals
                .filter((g) => g.period === p)
                .map((g) => {
                  const { value } = goalValue(g, data, now);
                  return (
                    <li key={g.id} className="group">
                      <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                        <span className="truncate">
                          <span className="mr-1.5 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">{t(`goal.${p}`)}</span>
                          {g.title}
                        </span>
                        <span className="flex items-center gap-1 tabular-nums text-muted-foreground">
                          {Math.round(value)}/{g.target}
                          <button aria-label={t("common.delete")} onClick={() => deleteGoal(g.id)} className="opacity-0 transition group-hover:opacity-100 focus:opacity-100">
                            <Trash2 className="size-3.5" />
                          </button>
                        </span>
                      </div>
                      <ProgressBar value={value / g.target} />
                    </li>
                  );
                }),
            )}
          </ul>
        )}
      </BentoCard>

      {/* quests */}
      <BentoCard className="col-span-2 md:col-span-3 lg:col-span-8" delay={0.4} title={t("dash.quests")} icon={<Trophy />} action={<Link href="/achievements" className="text-xs text-primary">{t("nav.achievements")} →</Link>}>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {allQuests.map((q) => {
            const prog = questProgress(q, data, now);
            const claimed = isQuestClaimed(q, data.xpEvents);
            const ready = prog >= q.target;
            return (
              <li key={`${q.code}-${q.periodKey}`} className="flex flex-col gap-2 rounded-2xl border border-border p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">{q.title[locale]}</p>
                  <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
                    {q.period === "daily" ? t("ach.daily") : q.period === "weekly" ? t("ach.weekly") : t("ach.monthly")}
                  </span>
                </div>
                <ProgressBar value={prog / q.target} color={claimed ? "#10b981" : undefined} />
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    {Math.min(prog, q.target)}/{q.target}
                  </span>
                  {claimed ? (
                    <span className="font-medium text-emerald-600">{t("dash.claimed")}</span>
                  ) : (
                    <Button size="sm" variant={ready ? "default" : "ghost"} disabled={!ready} onClick={async () => notifyXp(await claimQuest(q))}>
                      <Gift /> {t("dash.claim")}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </BentoCard>

      {/* quote of the day */}
      <BentoCard className="relative col-span-2 overflow-hidden border-transparent! bg-sage-soft shadow-none! md:col-span-6 lg:col-span-12" delay={0.44}>
        <Branch className="pointer-events-none absolute -bottom-2 right-3 h-28 sm:right-8 sm:h-32" />
        <figure className="relative flex gap-3 pr-20 sm:pr-32">
          <span className="font-serif text-5xl leading-none text-sage" aria-hidden="true">“</span>
          <blockquote className="pt-2 text-base leading-relaxed sm:text-lg" data-testid="daily-quote">
            {QUOTES[locale][dayIndex % QUOTES[locale].length]}
          </blockquote>
        </figure>
      </BentoCard>

      <Dialog open={goalOpen} onOpenChange={setGoalOpen} title={t("goal.new")}>
        <GoalForm onDone={() => setGoalOpen(false)} />
      </Dialog>
    </div>
  );
}
