"use client";
import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, BookOpenCheck, CheckCircle2, Clock, GraduationCap, Layers, Play, Sparkles } from "lucide-react";
import { BentoCard } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/states";
import { useProfile } from "@/lib/hooks/use-data";
import { useT } from "@/lib/i18n";
import { periodRange } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { COURSE, ALL_LESSONS } from "../content/course";
import { reviewQueue } from "../lib/english-service";
import { wordsLearnedIn } from "../lib/stats";
import { EnglishTabs, useEnglishData } from "./shared";

export function EnglishHome() {
  const t = useT();
  const data = useEnglishData();
  const profile = useProfile();

  const view = useMemo(() => {
    if (!data) return null;
    const prog = new Map(data.progress.map((p) => [p.lesson_id, p]));
    const level = profile?.cefr_level ?? null;
    // next lesson: first not completed lesson at or above the learner's level
    const startIdx = level ? Math.max(0, ALL_LESSONS.findIndex((l) => l.id.startsWith(level.toLowerCase()))) : 0;
    const next = ALL_LESSONS.slice(startIdx).find((l) => prog.get(l.id)?.status !== "completed") ?? ALL_LESSONS.find((l) => prog.get(l.id)?.status !== "completed");
    const week = periodRange("week", new Date(), (profile?.week_start ?? 1) as 0 | 1);
    return {
      prog,
      level,
      next,
      due: reviewQueue(data.cards).length,
      cards: data.cards.length,
      words: wordsLearnedIn(data.reviews, "0000-01-01", "9999-12-31"),
      lessons: data.progress.filter((p) => p.status === "completed").length,
      minutes: data.timeLogs.filter((l) => l.activity === "english" && l.log_date >= week.start && l.log_date <= week.end).reduce((a, l) => a + l.minutes, 0),
    };
  }, [data, profile]);

  if (!view) return <Skeleton className="h-96 rounded-3xl" />;

  return (
    <div className="space-y-4">
      <EnglishTabs />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-6 lg:grid-cols-12">
        <BentoCard className="col-span-2 md:col-span-3 lg:col-span-4" title={t("en.yourLevel")} icon={<GraduationCap className="text-indigo-500" />}>
          {view.level ? (
            <div className="flex items-end justify-between gap-2">
              <p className="text-5xl font-black tracking-tight text-indigo-500" data-testid="cefr-level">
                {view.level}
              </p>
              <Button asChild variant="ghost" size="sm">
                <Link href="/english/placement">{t("en.retake")}</Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{t("en.noLevel")}</p>
              <Button asChild className="w-full">
                <Link href="/english/placement">
                  <Sparkles /> {t("en.takeTest")}
                </Link>
              </Button>
            </div>
          )}
        </BentoCard>

        <BentoCard className="col-span-2 md:col-span-3 lg:col-span-4" delay={0.04} title={t("en.continue")} icon={<Play className="text-emerald-500" />}>
          {view.next ? (
            <Link href={`/english/lesson?id=${view.next.id}`} className="group block rounded-2xl bg-emerald-500/10 p-4 transition hover:bg-emerald-500/15">
              <p className="text-xs font-semibold text-emerald-600">{view.next.id.slice(0, 2).toUpperCase()}</p>
              <p className="font-semibold">{view.next.title}</p>
              <p className="text-sm text-muted-foreground">{view.next.titleVi}</p>
              <p className="mt-2 flex items-center gap-1 text-sm font-medium text-emerald-600">
                {t("en.start")} <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
              </p>
            </Link>
          ) : (
            <p className="text-sm text-muted-foreground">{t("en.completed")} 🎉</p>
          )}
        </BentoCard>

        <BentoCard className="col-span-2 md:col-span-6 lg:col-span-4" delay={0.08} title={t("en.dueToday")} icon={<Layers className="text-amber-500" />}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-4xl font-bold tabular-nums" data-testid="due-count">
                {view.due}
              </p>
              <p className="text-xs text-muted-foreground">{t("en.cardsTotal", { n: view.cards })}</p>
            </div>
            <Button asChild variant={view.due ? "default" : "outline"}>
              <Link href="/english/review">{t("en.reviewNow")}</Link>
            </Button>
          </div>
        </BentoCard>

        {[
          { v: view.words, l: t("en.wordsLearned"), icon: BookOpenCheck },
          { v: view.lessons, l: t("en.lessonsDone"), icon: CheckCircle2 },
          { v: view.minutes, l: t("en.minutesWeek"), icon: Clock },
        ].map((s, i) => (
          <BentoCard key={s.l} className={cn("md:col-span-2 lg:col-span-4", i === 2 && "col-span-2")} delay={0.1 + i * 0.03}>
            <div className="flex items-center gap-3">
              <s.icon className="size-5 text-muted-foreground" />
              <div>
                <p className="text-2xl font-bold tabular-nums">{s.v}</p>
                <p className="text-xs text-muted-foreground">{s.l}</p>
              </div>
            </div>
          </BentoCard>
        ))}

        <BentoCard className="col-span-2 md:col-span-6 lg:col-span-12" delay={0.15} title={t("en.path")} icon={<GraduationCap />}>
          <div className="grid gap-4 lg:grid-cols-2">
            {COURSE.map((lv) => {
              const lessons = lv.units.flatMap((u) => u.chapters.flatMap((c) => c.lessons));
              const done = lessons.filter((l) => view.prog.get(l.id)?.status === "completed").length;
              return (
                <section key={lv.id} className={cn("rounded-2xl border border-border p-4", view.level === lv.id && "border-indigo-500/60 bg-indigo-500/5")}>
                  <header className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="font-semibold">{lv.title}</h3>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {done}/{lessons.length}
                    </span>
                  </header>
                  <p className="mb-3 text-xs text-muted-foreground">{lv.description}</p>
                  {lv.units.map((u) => (
                    <div key={u.id} className="space-y-2">
                      <p className="text-xs font-semibold uppercase text-muted-foreground">{u.title}</p>
                      {u.chapters.map((c) => (
                        <div key={c.id}>
                          <p className="mb-1 text-sm font-medium">{c.title}</p>
                          <ol className="space-y-1">
                            {c.lessons.map((l) => {
                              const p = view.prog.get(l.id);
                              const ok = p?.status === "completed";
                              return (
                                <li key={l.id}>
                                  <Link href={`/english/lesson?id=${l.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-muted" data-testid={`lesson-${l.id}`}>
                                    <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold", ok ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground")}>
                                      {ok ? "✓" : l.id.split("-").slice(1).join(".")}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate text-sm">{l.title}</span>
                                      <span className="block truncate text-xs text-muted-foreground">{l.titleVi}</span>
                                    </span>
                                    {p && <span className="text-xs tabular-nums text-muted-foreground">{t("en.best", { n: Math.round(p.best_score) })}</span>}
                                  </Link>
                                </li>
                              );
                            })}
                          </ol>
                        </div>
                      ))}
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{t("en.contentNote")}</p>
        </BentoCard>
      </div>
    </div>
  );
}
