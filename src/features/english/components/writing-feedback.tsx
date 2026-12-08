"use client";
import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { callAi } from "@/features/ai/client";
import type { AiResult } from "@/features/ai/prompts";
import { aiErrorKey } from "@/features/notes/components/ai-panel";
import { useProfile } from "@/lib/hooks/use-data";
import { useT, type MessageKey } from "@/lib/i18n";

type Feedback = Extract<AiResult, { task: "writing_feedback" }>;

export function WritingFeedbackView({ f }: { f: Feedback }) {
  const t = useT();
  return (
    <div className="space-y-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm" data-testid="writing-feedback">
      <p className="flex items-center gap-2 font-semibold">
        <Sparkles className="size-4 text-primary" /> {t("en.tutor.aiScore")}: <span className="tabular-nums">{f.score}/100</span>
      </p>
      {f.summary && <p>{f.summary}</p>}
      {f.comments.length > 0 && (
        <ul className="list-disc space-y-1 pl-5">
          {f.comments.map((c, i) => (
            <li key={i}>
              <span className="font-medium">{c.issue}</span>
              {c.suggestion && <span className="text-muted-foreground"> → {c.suggestion}</span>}
            </li>
          ))}
        </ul>
      )}
      {f.corrected && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{t("en.tutor.corrected")}</p>
          <p className="whitespace-pre-wrap rounded-xl bg-card p-3">{f.corrected}</p>
        </div>
      )}
    </div>
  );
}

/** Button that asks the AI to assess a piece of writing (needs a server AI key). */
export function WritingFeedbackButton({ task, text, label }: { task: string; text: string; label?: string }) {
  const t = useT();
  const profile = useProfile();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [res, setRes] = useState<Feedback | null>(null);
  return (
    <div className="space-y-2">
      {!res && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy || !text.trim()}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              const r = await callAi({ task: "writing_feedback", text, prompt: task, level: profile?.cefr_level ?? "B1" });
              if (r.task === "writing_feedback") setRes(r);
            } catch (e) {
              setError(aiErrorKey(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {label ?? t("en.tutor.aiFeedback")}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-xs text-amber-600">
          {t(error)}
        </p>
      )}
      {res && <WritingFeedbackView f={res} />}
    </div>
  );
}
