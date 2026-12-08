"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, Mic, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Exercise } from "../content/types";
import { grade, seededShuffle, wordCount, type Answer, type GradeResult } from "../lib/grade";
import { SpeakButton, useRecognizer, useSpeechSupported, useTtsSupported } from "./shared";
import { WritingFeedbackButton } from "./writing-feedback";

const option = (selected: boolean, state?: "right" | "wrong") =>
  cn(
    "w-full rounded-2xl border px-4 py-3 text-left text-sm transition",
    state === "right" ? "border-emerald-500 bg-emerald-500/10" : state === "wrong" ? "border-red-500 bg-red-500/10" : selected ? "border-primary bg-primary/10 font-medium" : "border-border hover:bg-muted",
  );

function filled(ex: Exercise, a: Answer): boolean {
  switch (ex.type) {
    case "multiple_choice":
    case "grammar_context":
    case "dialogue":
    case "error_find":
      return typeof a === "number";
    case "reorder":
      return Array.isArray(a) && a.length === ex.answer.split(/\s+/).length;
    case "match_pairs":
      return !!a && Object.keys(a as Record<string, string>).length === ex.pairs.length;
    case "reading":
      return Array.isArray(a) && ex.questions.every((_, i) => typeof (a as number[])[i] === "number");
    default:
      return typeof a === "string" && a.trim().length > 0;
  }
}

/**
 * One exercise. The learner answers, presses Check, sees feedback, then Next.
 * `onDone(null)` means the exercise was skipped and is not scored.
 */
export function ExerciseView({ ex, onDone }: { ex: Exercise; onDone: (r: { result: GradeResult; answer: Answer } | null) => void }) {
  const t = useT();
  const [answer, setAnswer] = useState<Answer>(null);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [skipped, setSkipped] = useState(false);
  const locked = !!result || skipped;
  const speech = ex.type === "pronunciation" || ex.type === "shadowing";

  return (
    <div className="space-y-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary">{t(`en.types.${ex.type}`)}</p>
      <Body ex={ex} answer={answer} setAnswer={setAnswer} locked={locked} result={result} />

      {result && (
        <div role="status" className={cn("space-y-2 rounded-2xl border p-4 text-sm", result.correct ? "border-emerald-500/40 bg-emerald-500/10" : "border-amber-500/40 bg-amber-500/10")}>
          <p className="flex items-center gap-2 font-semibold">
            {result.correct ? <Check className="size-4 text-emerald-600" /> : <X className="size-4 text-amber-600" />}
            {result.correct ? t("en.correct") : t("en.incorrect")}
            <span className="ml-auto text-xs font-normal tabular-nums text-muted-foreground">{Math.round(result.score * 100)}%</span>
          </p>
          {(!result.correct || ex.type === "writing") && (
            <p>
              <span className="text-muted-foreground">{ex.type === "writing" ? t("en.modelAnswer") : t("en.answer")}: </span>
              <span className="font-medium" data-testid="expected">{result.expected}</span>
            </p>
          )}
          <p>{ex.explain}</p>
          {ex.type === "writing" && <WritingFeedbackButton task={ex.task} text={String(answer ?? "")} />}
          {ex.more && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <span>
                {t("en.moreExample")}: <em>{ex.more}</em>
              </span>
              <SpeakButton text={ex.more} size="icon-sm" />
            </p>
          )}
        </div>
      )}
      {skipped && <p className="rounded-2xl bg-muted p-3 text-sm text-muted-foreground">{t("en.skipped")}</p>}

      <div className="flex flex-wrap justify-end gap-2">
        {!locked && (speech || ex.type === "dictation") && (
          <Button variant="ghost" onClick={() => setSkipped(true)}>
            {t("en.skip")}
          </Button>
        )}
        {!locked ? (
          <Button disabled={!filled(ex, answer)} onClick={() => setResult(grade(ex, answer))}>
            {t("en.check")}
          </Button>
        ) : (
          <Button onClick={() => onDone(skipped ? null : { result: result!, answer })}>{t("en.next")}</Button>
        )}
      </div>
    </div>
  );
}

function Body({ ex, answer, setAnswer, locked, result }: { ex: Exercise; answer: Answer; setAnswer: (a: Answer) => void; locked: boolean; result: GradeResult | null }) {
  const t = useT();
  switch (ex.type) {
    case "multiple_choice":
    case "grammar_context":
    case "dialogue":
      return (
        <div className="space-y-3">
          {ex.type === "grammar_context" && <p className="rounded-2xl bg-muted/60 p-3 text-sm italic">{ex.context}</p>}
          {ex.type === "dialogue" && (
            <div className="space-y-2">
              {ex.turns.map((turn, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">{turn.who}</span>
                  <p className="flex-1 rounded-2xl rounded-tl-sm bg-muted px-3 py-2 text-sm">{turn.text}</p>
                  <SpeakButton text={turn.text} size="icon-sm" />
                </div>
              ))}
            </div>
          )}
          {"prompt" in ex && <p className="text-lg font-medium">{ex.prompt}</p>}
          <div className="space-y-2" role="radiogroup">
            {ex.options.map((o, i) => (
              <button
                key={i}
                role="radio"
                aria-checked={answer === i}
                disabled={locked}
                onClick={() => setAnswer(i)}
                className={option(answer === i, result ? (i === ex.answer ? "right" : answer === i ? "wrong" : undefined) : undefined)}
              >
                {o}
              </button>
            ))}
          </div>
        </div>
      );
    case "fill_blank":
      return (
        <div className="space-y-3">
          <p className="text-lg font-medium">{ex.sentence}</p>
          {ex.hint && <p className="text-xs text-muted-foreground">{ex.hint}</p>}
          <Input aria-label={t("en.typeAnswer")} placeholder={t("en.typeAnswer")} disabled={locked} value={(answer as string) ?? ""} onChange={(e) => setAnswer(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
        </div>
      );
    case "translate_en_vi":
    case "translate_vi_en":
      return (
        <div className="space-y-3">
          <div className="flex items-start gap-2">
            <p className="flex-1 text-lg font-medium">{ex.source}</p>
            {ex.type === "translate_en_vi" && <SpeakButton text={ex.source} size="icon-sm" />}
          </div>
          <Textarea aria-label={t("en.typeAnswer")} placeholder={t("en.typeAnswer")} disabled={locked} value={(answer as string) ?? ""} onChange={(e) => setAnswer(e.target.value)} spellCheck={false} />
        </div>
      );
    case "dictation":
      return <Dictation text={ex.text} answer={answer} setAnswer={setAnswer} locked={locked} />;
    case "pronunciation":
    case "shadowing":
      return <SpeechTask text={ex.text} shadow={ex.type === "shadowing"} setAnswer={setAnswer} locked={locked} />;
    case "reorder":
      return <Reorder id={ex.id} sentence={ex.answer} answer={(answer as string[]) ?? []} setAnswer={setAnswer} locked={locked} />;
    case "match_pairs":
      return <Match id={ex.id} pairs={ex.pairs} answer={(answer as Record<string, string>) ?? {}} setAnswer={setAnswer} locked={locked} />;
    case "reading": {
      const arr = (answer as number[]) ?? [];
      return (
        <div className="space-y-4">
          <div className="flex items-start gap-2">
            <p className="flex-1 rounded-2xl bg-muted/60 p-4 text-sm leading-relaxed">{ex.passage}</p>
            <SpeakButton text={ex.passage} size="icon-sm" />
          </div>
          {ex.questions.map((q, qi) => (
            <fieldset key={qi} className="space-y-2">
              <legend className="mb-2 text-sm font-medium">
                {qi + 1}. {q.q}
              </legend>
              {q.options.map((o, i) => (
                <button
                  key={i}
                  role="radio"
                  aria-checked={arr[qi] === i}
                  disabled={locked}
                  onClick={() => {
                    const next = [...arr];
                    next[qi] = i;
                    setAnswer(next);
                  }}
                  className={option(arr[qi] === i, result ? (i === q.answer ? "right" : arr[qi] === i ? "wrong" : undefined) : undefined)}
                >
                  {o}
                </button>
              ))}
            </fieldset>
          ))}
        </div>
      );
    }
    case "error_find": {
      const tokens = ex.sentence.split(/\s+/);
      return (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("en.tapError")}</p>
          <div className="flex flex-wrap gap-2">
            {tokens.map((tok, i) => (
              <button
                key={i}
                disabled={locked}
                aria-pressed={answer === i}
                onClick={() => setAnswer(i)}
                className={cn(
                  "rounded-xl border px-3 py-2 text-base",
                  result && i === ex.errorIndex ? "border-emerald-500 bg-emerald-500/10" : result && answer === i ? "border-red-500 bg-red-500/10" : answer === i ? "border-primary bg-primary/10" : "border-border hover:bg-muted",
                )}
              >
                {tok}
              </button>
            ))}
          </div>
        </div>
      );
    }
    case "writing": {
      const text = (answer as string) ?? "";
      const n = wordCount(text);
      return (
        <div className="space-y-3">
          <p className="text-lg font-medium">{ex.task}</p>
          <p className="text-xs text-muted-foreground">{t("en.minWords", { n: ex.minWords, k: ex.keywords.join(", ") })}</p>
          <Textarea aria-label={t("en.typeAnswer")} className="min-h-40" disabled={locked} value={text} onChange={(e) => setAnswer(e.target.value)} />
          <p className={cn("text-right text-xs tabular-nums", n >= ex.minWords ? "text-emerald-600" : "text-muted-foreground")}>{t("en.wordsCount", { n })}</p>
        </div>
      );
    }
  }
}

function Dictation({ text, answer, setAnswer, locked }: { text: string; answer: Answer; setAnswer: (a: Answer) => void; locked: boolean }) {
  const t = useT();
  const tts = useTtsSupported();
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <SpeakButton text={text} />
        <SpeakButton text={text} rate={0.65} label={t("en.slow")} />
      </div>
      {!tts && <p className="text-xs text-amber-600">{t("en.noTts")}</p>}
      <Textarea aria-label={t("en.typeAnswer")} placeholder={t("en.typeAnswer")} disabled={locked} value={(answer as string) ?? ""} onChange={(e) => setAnswer(e.target.value)} spellCheck={false} autoCapitalize="off" />
    </div>
  );
}

function SpeechTask({ text, shadow, setAnswer, locked }: { text: string; shadow: boolean; setAnswer: (a: Answer) => void; locked: boolean }) {
  const t = useT();
  const supported = useSpeechSupported();
  const rec = useRecognizer("en-US");
  // the latest transcript is the answer
  const said = rec.transcript;
  useEffect(() => {
    setAnswer(said || null);
  }, [said, setAnswer]);
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        <p className="flex-1 text-lg font-medium">{text}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <SpeakButton text={text} />
        {shadow && <SpeakButton text={text} rate={0.75} label={t("en.slow")} />}
        {supported && !locked && (
          <Button variant={rec.listening ? "destructive" : "default"} onClick={rec.listening ? rec.stop : rec.start}>
            {rec.listening ? <Square /> : <Mic />}
            {rec.listening ? t("en.stopSpeak") : t("en.speak")}
          </Button>
        )}
      </div>
      {!supported && <p className="rounded-2xl bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">{t("en.noSpeech")}</p>}
      {rec.error && <p className="text-xs text-red-500">{rec.error}</p>}
      {said && (
        <p className="text-sm">
          <span className="text-muted-foreground">{t("en.youSaid")}: </span>
          {said}
        </p>
      )}
    </div>
  );
}

function Reorder({ id, sentence, answer, setAnswer, locked }: { id: string; sentence: string; answer: string[]; setAnswer: (a: Answer) => void; locked: boolean }) {
  const t = useT();
  const bank = useMemo(() => seededShuffle(sentence.split(/\s+/).map((w, i) => ({ w, i })), id), [sentence, id]);
  const [picked, setPicked] = useState<number[]>([]);
  const pick = (next: number[]) => {
    setPicked(next);
    setAnswer(next.map((i) => bank[i].w));
  };
  void answer;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t("en.tapWords")}</p>
      <div className="flex min-h-14 flex-wrap gap-2 rounded-2xl border border-dashed border-border p-2" data-testid="reorder-line">
        {picked.map((bi, k) => (
          <button key={bi} disabled={locked} onClick={() => pick(picked.filter((_, j) => j !== k))} className="rounded-xl bg-primary/10 px-3 py-2 text-base font-medium">
            {bank[bi].w}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" data-testid="reorder-bank">
        {bank.map((tok, bi) => (
          <button
            key={bi}
            disabled={locked || picked.includes(bi)}
            onClick={() => pick([...picked, bi])}
            className={cn("rounded-xl border border-border px-3 py-2 text-base", picked.includes(bi) && "opacity-30")}
          >
            {tok.w}
          </button>
        ))}
      </div>
    </div>
  );
}

function Match({ id, pairs, answer, setAnswer, locked }: { id: string; pairs: [string, string][]; answer: Record<string, string>; setAnswer: (a: Answer) => void; locked: boolean }) {
  const rights = useMemo(() => seededShuffle(pairs.map((p) => p[1]), id), [pairs, id]);
  const [left, setLeft] = useState<string | null>(null);
  const usedRight = new Set(Object.values(answer));
  const colors = ["bg-sky-500/15 border-sky-500", "bg-violet-500/15 border-violet-500", "bg-amber-500/15 border-amber-500", "bg-emerald-500/15 border-emerald-500", "bg-pink-500/15 border-pink-500", "bg-teal-500/15 border-teal-500"];
  const colorOfLeft = (l: string) => colors[pairs.findIndex((p) => p[0] === l) % colors.length];
  const leftOfRight = (r: string) => Object.keys(answer).find((k) => answer[k] === r);
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="space-y-2">
        {pairs.map(([l]) => (
          <button
            key={l}
            disabled={locked}
            aria-pressed={left === l}
            onClick={() => {
              if (answer[l]) {
                const next = { ...answer };
                delete next[l];
                setAnswer(next);
              }
              setLeft(l);
            }}
            className={cn("w-full rounded-xl border px-3 py-2.5 text-left text-sm", answer[l] ? colorOfLeft(l) : left === l ? "border-primary ring-2 ring-primary/30" : "border-border")}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="space-y-2">
        {rights.map((r) => {
          const owner = leftOfRight(r);
          return (
            <button
              key={r}
              disabled={locked || !left}
              onClick={() => {
                if (!left) return;
                const next = { ...answer };
                if (owner) delete next[owner];
                next[left] = r;
                setAnswer(next);
                setLeft(null);
              }}
              className={cn("w-full rounded-xl border px-3 py-2.5 text-left text-sm", owner ? colorOfLeft(owner) : "border-border", !owner && usedRight.has(r) && "opacity-40")}
            >
              {r}
            </button>
          );
        })}
      </div>
    </div>
  );
}
