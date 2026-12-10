"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Trophy, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { notifyXp } from "@/components/app/xp-toast";
import { Markdown } from "@/features/notes/components/markdown";
import { useT } from "@/lib/i18n";
import { ALL_LESSONS, LESSON_BY_ID, levelOfLesson } from "../content/course";
import { PASS_SCORE } from "../lib/grade";
import { finishLesson, recordAttempt } from "../lib/english-service";
import { ExerciseView } from "./exercise";

type Phase = { kind: "intro" } | { kind: "ex"; i: number } | { kind: "done"; score: number; passed: boolean; gained: number };

export function LessonPage({ id }: { id: string }) {
  const t = useT();
  const lesson = LESSON_BY_ID.get(id);
  const [phase, setPhase] = useState<Phase>({ kind: "intro" });
  const [scores, setScores] = useState<number[]>([]);
  const [startedAt, setStartedAt] = useState(() => new Date());
  const [saving, setSaving] = useState(false);

  if (!lesson) return <EmptyState text="404" action={<Link href="/english">{t("en.backToPath")}</Link>} />;
  const total = lesson.exercises.length;
  const idx = ALL_LESSONS.findIndex((l) => l.id === id);
  const nextLesson = ALL_LESSONS[idx + 1];

  async function onDone(i: number, r: Parameters<Parameters<typeof ExerciseView>[0]["onDone"]>[0]) {
    const ex = lesson!.exercises[i];
    const nextScores = r ? [...scores, r.result.score] : scores;
    if (r) {
      setScores(nextScores);
      recordAttempt(lesson!.id, ex, r.result, r.answer).catch(() => {});
    }
    if (i + 1 < total) {
      setPhase({ kind: "ex", i: i + 1 });
      return;
    }
    setSaving(true);
    try {
      const res = await finishLesson(lesson!.id, nextScores, startedAt);
      notifyXp(res.gained);
      setPhase({ kind: "done", score: res.score, passed: res.passed, gained: res.gained });
    } catch (e) {
      toast.error(String(e));
    } finally {
      setSaving(false);
    }
  }

  function restart() {
    setScores([]);
    setStartedAt(new Date());
    setPhase({ kind: "intro" });
  }

  const step = phase.kind === "ex" ? phase.i : phase.kind === "done" ? total : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon-sm" aria-label={t("en.backToPath")}>
          <Link href="/english">{phase.kind === "ex" ? <X /> : <ArrowLeft />}</Link>
        </Button>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={step}>
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(step / total) * 100}%` }} />
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          {Math.min(step + (phase.kind === "ex" ? 1 : 0), total)}/{total}
        </span>
      </div>

      <Card className="p-5 sm:p-6">
        {phase.kind === "intro" && (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold text-primary">{levelOfLesson(lesson.id)}</p>
              <h1 className="text-2xl font-bold">{lesson.title}</h1>
              <p className="text-muted-foreground">{lesson.titleVi}</p>
            </div>
            <div className="rounded-2xl bg-muted/60 p-4">
              <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{t("en.grammarNote")}</p>
              <Markdown text={lesson.intro} />
            </div>
            <Button className="w-full" size="lg" onClick={() => setPhase({ kind: "ex", i: 0 })}>
              {t("en.start")} <ArrowRight />
            </Button>
          </div>
        )}
        {phase.kind === "ex" && <ExerciseView key={lesson.exercises[phase.i].id} ex={lesson.exercises[phase.i]} onDone={(r) => !saving && onDone(phase.i, r)} />}
        {phase.kind === "done" && (
          <div className="space-y-4 text-center">
            <Trophy className="mx-auto size-12 text-amber-500" />
            <h1 className="text-xl font-bold">{t("en.lessonDone")}</h1>
            <p className="text-4xl font-bold tabular-nums" data-testid="lesson-score">
              {phase.score}%
            </p>
            <p className={phase.passed ? "text-emerald-600" : "text-amber-600"}>{phase.passed ? t("en.passed") : t("en.notPassed", { n: PASS_SCORE })}</p>
            {phase.gained > 0 && <p className="text-sm font-semibold text-primary">+{phase.gained} XP</p>}
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={restart}>
                {t("en.retry")}
              </Button>
              <Button asChild variant="outline">
                <Link href="/english">{t("en.backToPath")}</Link>
              </Button>
              {phase.passed && nextLesson && (
                <Button asChild>
                  <Link href={`/english/lesson?id=${nextLesson.id}`}>
                    {t("en.continue")} <ArrowRight />
                  </Link>
                </Button>
              )}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
