"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Check, ListTodo, Loader2, Sparkles, Tags, Text } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT, type MessageKey } from "@/lib/i18n";
import type { AiResult } from "@/features/ai/prompts";
import { AiError, callAi } from "@/features/ai/client";
import { createTask } from "@/features/tasks/lib/task-service";

type Extract = Extract_<AiResult, "extract_tasks">;
type Extract_<T, K> = T extends { task: K } ? T : never;

export function aiErrorKey(e: unknown): MessageKey {
  if (e instanceof AiError && ["offline", "notConfigured", "needLogin"].includes(e.message)) return `ai.${e.message as "offline"}`;
  return "ai.error";
}

/** AI actions for a note: summarize (insert), classify (apply tags/folder), extract tasks (create selected). */
export function AiPanel({
  text,
  folders,
  tags,
  onInsert,
  onClassify,
}: {
  text: string;
  folders: string[];
  tags: string[];
  onInsert: (md: string) => void;
  onClassify: (tags: string[], folder: string | null) => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<AiResult | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [error, setError] = useState<MessageKey | null>(null);

  async function run(task: "summarize" | "classify" | "extract_tasks") {
    if (!text.trim()) return setError("ai.empty");
    setBusy(task);
    setError(null);
    setResult(null);
    try {
      const r = await callAi({ task, text, folders, tags });
      setResult(r);
      if (r.task === "extract_tasks") setPicked(new Set(r.tasks.map((_, i) => i)));
    } catch (e) {
      setError(aiErrorKey(e));
    } finally {
      setBusy(null);
    }
  }

  async function createPicked(r: Extract) {
    let n = 0;
    for (const [i, x] of r.tasks.entries()) {
      if (!picked.has(i)) continue;
      await createTask({ title: x.title, due_date: x.due_date, priority: x.priority });
      n++;
    }
    toast.success(t("ai.created", { n }));
    setResult(null);
  }

  const actions = [
    { k: "summarize" as const, label: t("ai.summarize"), icon: Text },
    { k: "classify" as const, label: t("ai.classify"), icon: Tags },
    { k: "extract_tasks" as const, label: t("ai.extract"), icon: ListTodo },
  ];

  return (
    <div className="space-y-2 rounded-2xl border border-border bg-muted/30 p-3" aria-label={t("ai.title")} role="region">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-primary" />
        <span className="text-xs font-medium">{t("ai.title")}</span>
        {actions.map(({ k, label, icon: I }) => (
          <Button key={k} type="button" size="sm" variant="outline" disabled={busy !== null} onClick={() => run(k)}>
            {busy === k ? <Loader2 className="animate-spin" /> : <I />} {label}
          </Button>
        ))}
      </div>
      {busy && <p className="text-xs text-muted-foreground">{t("ai.working")}</p>}
      {error && (
        <p role="alert" className="text-xs text-red-500">
          {t(error)}
        </p>
      )}
      {result?.task === "summarize" && (
        <div className="space-y-2">
          <p className="whitespace-pre-wrap rounded-xl bg-card p-3 text-sm">{result.summary}</p>
          <Button type="button" size="sm" onClick={() => (onInsert(`> **${t("ai.summarize")}:** ${result.summary.replace(/\n+/g, " ")}\n\n`), setResult(null))}>
            {t("ai.insert")}
          </Button>
        </div>
      )}
      {result?.task === "classify" && (
        <div className="space-y-2 text-sm">
          <div className="flex flex-wrap gap-1">
            {result.tags.map((x) => (
              <span key={x} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                #{x}
              </span>
            ))}
          </div>
          {result.folder && (
            <p className="text-xs text-muted-foreground">
              {t("ai.suggestFolder")}: <b>{result.folder}</b>
            </p>
          )}
          <Button type="button" size="sm" onClick={() => (onClassify(result.tags, result.folder), setResult(null))}>
            <Check /> {t("ai.apply")}
          </Button>
        </div>
      )}
      {result?.task === "extract_tasks" &&
        (result.tasks.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t("ai.noTasks")}</p>
        ) : (
          <div className="space-y-2">
            <ul className="space-y-1">
              {result.tasks.map((x, i) => (
                <li key={i}>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={picked.has(i)}
                      onChange={() => setPicked((s) => (s.has(i) ? new Set([...s].filter((v) => v !== i)) : new Set([...s, i])))}
                    />
                    <span className="flex-1">{x.title}</span>
                    {x.due_date && <span className="text-xs text-muted-foreground">{x.due_date}</span>}
                  </label>
                </li>
              ))}
            </ul>
            <Button type="button" size="sm" disabled={picked.size === 0} onClick={() => createPicked(result)}>
              {t("ai.createTasks")}
            </Button>
          </div>
        ))}
    </div>
  );
}
