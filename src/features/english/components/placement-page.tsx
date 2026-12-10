"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, GraduationCap, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { PLACEMENT } from "../content/placement";
import { COURSE } from "../content/course";
import { LEVELS, PLACEMENT_LENGTH, answerPlacement, nextItem, placementResult, startPlacement, type PlacementState } from "../lib/placement";
import { savePlacement } from "../lib/english-service";
import { EnglishTabs } from "./shared";

export function PlacementPage() {
  const t = useT();
  const [state, setState] = useState<PlacementState | null>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const [result, setResult] = useState<ReturnType<typeof placementResult> | null>(null);
  const [saving, setSaving] = useState(false);

  const item = state && !result ? nextItem(state, PLACEMENT) : null;

  async function submit() {
    if (!state || !item || choice === null) return;
    const next = answerPlacement(state, item, choice);
    setChoice(null);
    if (nextItem(next, PLACEMENT)) {
      setState(next);
      return;
    }
    const r = placementResult(next);
    setSaving(true);
    try {
      await savePlacement(r.level, r.correct, r.total, { answers: next.answers, byLevel: r.byLevel });
      setState(next);
      setResult(r);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setSaving(false);
    }
  }

  const firstLesson = result ? COURSE.find((l) => l.id === result.level)?.units[0]?.chapters[0]?.lessons[0] : null;

  return (
    <div className="space-y-4">
      <EnglishTabs />
      <Card className="mx-auto max-w-2xl p-6">
        {!state && (
          <div className="space-y-4 text-center">
            <GraduationCap className="mx-auto size-12 text-indigo-500" />
            <h1 className="text-xl font-bold">{t("en.placement")}</h1>
            <p className="text-muted-foreground">{t("en.placementIntro")}</p>
            <Button size="lg" onClick={() => setState(startPlacement())}>
              <Sparkles /> {t("en.start")}
            </Button>
          </div>
        )}

        {item && state && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{t("en.question", { a: state.answers.length + 1, b: PLACEMENT_LENGTH })}</span>
              <div className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-indigo-500 transition-all" style={{ width: `${(state.answers.length / PLACEMENT_LENGTH) * 100}%` }} />
              </div>
            </div>
            <p className="text-lg font-medium" data-testid="placement-prompt">
              {item.prompt}
            </p>
            <div className="space-y-2" role="radiogroup">
              {item.options.map((o, i) => (
                <button
                  key={i}
                  role="radio"
                  aria-checked={choice === i}
                  onClick={() => setChoice(i)}
                  className={cn("w-full rounded-2xl border px-4 py-3 text-left text-sm", choice === i ? "border-primary bg-primary/10 font-medium" : "border-border hover:bg-muted")}
                >
                  {o}
                </button>
              ))}
            </div>
            <div className="flex justify-end">
              <Button disabled={choice === null || saving} onClick={submit}>
                {t("en.next")} <ArrowRight />
              </Button>
            </div>
          </div>
        )}

        {result && (
          <div className="space-y-5 text-center">
            <p className="text-sm text-muted-foreground">
              {result.correct}/{result.total}
            </p>
            <p className="text-2xl font-bold" data-testid="placement-result">
              {t("en.placementResult", { l: result.level })}
            </p>
            <div className="grid grid-cols-4 gap-2">
              {LEVELS.map((l) => {
                const s = result.byLevel[l];
                return (
                  <div key={l} className={cn("rounded-2xl p-3", l === result.level ? "bg-indigo-500/15" : "bg-muted/60")}>
                    <p className="font-semibold">{l}</p>
                    <p className="text-xs tabular-nums text-muted-foreground">{s.total ? `${s.right}/${s.total}` : "–"}</p>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild variant="outline">
                <Link href="/english">{t("en.backToPath")}</Link>
              </Button>
              {firstLesson && (
                <Button asChild>
                  <Link href={`/english/lesson?id=${firstLesson.id}`}>
                    {t("en.startLevel", { l: result.level })} <ArrowRight />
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
