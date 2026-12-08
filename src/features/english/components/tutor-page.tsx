"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Loader2, MessageSquarePlus, Mic, PenLine, Send, Square, Trash2, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/states";
import { callAi } from "@/features/ai/client";
import { TUTOR_SCENARIOS, type AiResult, type TutorScenario } from "@/features/ai/prompts";
import { aiErrorKey } from "@/features/notes/components/ai-panel";
import { useProfile, useRows } from "@/lib/hooks/use-data";
import { useT, type MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { TutorChat, TutorMessage } from "@/lib/types";
import { notifyXp } from "@/components/app/xp-toast";
import { logEnglishMinutes } from "../lib/english-service";
import { appendMessages, createChat, deleteChat, historyFor } from "../lib/tutor-service";
import { EnglishTabs, SpeakButton, speak, useRecognizer, useSpeechSupported } from "./shared";
import { WritingFeedbackView } from "./writing-feedback";

type Mode = "chat" | "writing";

export function TutorPage() {
  const t = useT();
  const chats = useRows("en_tutor_chats");
  const profile = useProfile();
  const [mode, setMode] = useState<Mode>("chat");
  const [openId, setOpenId] = useState<string | null>(null);
  const [scenario, setScenario] = useState<TutorScenario>("free");
  const started = useRef<number | null>(null);

  // minutes spent talking with the tutor count as English time
  useEffect(
    () => () => {
      if (started.current) logEnglishMinutes(Math.min(90, (Date.now() - started.current) / 60000), "AI tutor", "en_tutor", null).then(notifyXp).catch(() => {});
    },
    [],
  );

  const sorted = useMemo(() => [...(chats ?? [])].sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [chats]);
  if (!chats) return <Skeleton className="h-96 rounded-3xl" />;
  const open = sorted.find((c) => c.id === openId) ?? null;
  const level = profile?.cefr_level ?? "B1";

  return (
    <div className="space-y-4">
      <EnglishTabs />
      <div className="flex gap-1 rounded-xl bg-muted p-1 sm:w-fit">
        {(["chat", "writing"] as Mode[]).map((m) => (
          <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={cn("flex-1 rounded-lg px-3 py-1.5 text-sm sm:flex-none", mode === m ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}>
            {m === "chat" ? t("en.tutor.title") : t("en.tutor.writing")}
          </button>
        ))}
      </div>

      {mode === "writing" ? (
        <WritingCheck level={level} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className={cn("space-y-3 lg:col-span-4", open && "hidden lg:block")}>
            <Field label={t("en.tutor.scenario")}>
              <Select value={scenario} onChange={(e) => setScenario(e.target.value as TutorScenario)}>
                {TUTOR_SCENARIOS.map((s) => (
                  <option key={s} value={s}>
                    {t(`en.tutor.scenarios.${s}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Button
              className="w-full"
              onClick={async () => {
                const c = await createChat(scenario, level as TutorChat["level"], t(`en.tutor.scenarios.${scenario}`));
                setOpenId(c.id);
              }}
            >
              <MessageSquarePlus /> {t("en.tutor.newChat")}
            </Button>
            {sorted.length > 0 && <p className="pt-2 text-xs font-semibold uppercase text-muted-foreground">{t("en.tutor.chats")}</p>}
            <ul className="space-y-1">
              {sorted.map((c) => (
                <li key={c.id}>
                  <button onClick={() => setOpenId(c.id)} className={cn("w-full rounded-xl px-3 py-2 text-left hover:bg-muted", c.id === openId && "bg-muted")}>
                    <span className="block truncate text-sm font-medium">{c.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{c.messages.at(-1)?.content ?? "…"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <div className={cn("lg:col-span-8", !open && "hidden lg:block")}>
            {open ? (
              <ChatView key={open.id} chat={open} level={level} onBack={() => setOpenId(null)} onActive={() => (started.current ??= Date.now())} />
            ) : (
              <Card className="flex min-h-80 flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground">
                <Bot className="size-10 text-primary" />
                <p className="max-w-sm">{t("en.tutor.empty")}</p>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ChatView({ chat, level, onBack, onActive }: { chat: TutorChat; level: string; onBack: () => void; onActive: () => void }) {
  const t = useT();
  const [text, setText] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const mic = useSpeechSupported();
  const rec = useRecognizer("en-US", setText);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" }); // newer browsers return a Promise here: don't return it
  }, [chat.messages.length, pending]);

  async function send() {
    const msg = text.trim();
    if (!msg || pending) return;
    onActive();
    setPending(msg);
    setError(null);
    try {
      const r = (await callAi({ task: "tutor_chat", text: msg, history: historyFor(chat), level, scenario: chat.scenario as TutorScenario })) as AiResult;
      if (r.task !== "tutor_chat") throw new Error("shape");
      const now = new Date().toISOString();
      const user: TutorMessage = { role: "user", content: msg, at: now, corrections: r.corrections };
      const bot: TutorMessage = { role: "assistant", content: r.reply, at: now };
      await appendMessages(chat.id, [user, bot]);
      setText("");
      rec.setTranscript("");
      if (autoSpeak) speak(r.reply, "en-US");
    } catch (e) {
      setError(aiErrorKey(e)); // the message stays in the box so it can be sent again
    } finally {
      setPending(null);
    }
  }

  return (
    <Card className="flex h-[70dvh] min-h-96 flex-col p-0">
      <header className="flex items-center gap-2 border-b border-border px-4 py-3">
        <Button variant="ghost" size="sm" className="lg:hidden" onClick={onBack}>
          ←
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{chat.title}</p>
          <p className="text-xs text-muted-foreground">
            {t("en.tutor.level")}: {chat.level ?? level}
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-pressed={autoSpeak} aria-label={t("en.tutor.autoSpeak")} title={t("en.tutor.autoSpeak")} onClick={() => setAutoSpeak((v) => !v)}>
          {autoSpeak ? <Volume2 /> : <VolumeX />}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("en.tutor.deleteChat")}
          onClick={async () => {
            await deleteChat(chat.id);
            onBack();
          }}
        >
          <Trash2 />
        </Button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4" data-testid="chat-log">
        {chat.messages.map((m, i) => (
          <div key={i} className={cn("flex flex-col gap-1", m.role === "user" ? "items-end" : "items-start")}>
            <div className={cn("max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm", m.role === "user" ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm bg-muted")}>{m.content}</div>
            {m.role === "assistant" && <SpeakButton text={m.content} lang="en-US" size="icon-sm" />}
            {m.role === "user" && m.corrections && (
              <div className="max-w-[85%] rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs" data-testid="corrections">
                {m.corrections.length === 0 ? (
                  <p className="text-emerald-600">✓ {t("en.tutor.noErrors")}</p>
                ) : (
                  <ul className="space-y-1">
                    {m.corrections.map((c, j) => (
                      <li key={j}>
                        <span className="text-red-500 line-through">{c.wrong}</span> → <span className="font-medium text-emerald-600">{c.right}</span>
                        {c.note && <span className="block text-muted-foreground">{c.note}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        ))}
        {pending && (
          <div className="flex flex-col items-end gap-1">
            <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary/70 px-3 py-2 text-sm text-primary-foreground">{pending}</div>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> {t("en.tutor.thinking")}
            </p>
          </div>
        )}
        <div ref={bottom} />
      </div>
      {error && (
        <p role="alert" className="mx-4 mb-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
          {t(error)}
        </p>
      )}
      <form
        className="flex items-end gap-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {mic && (
          <Button type="button" variant={rec.listening ? "destructive" : "outline"} size="icon" aria-label={t("en.speak")} onClick={rec.listening ? rec.stop : rec.start}>
            {rec.listening ? <Square /> : <Mic />}
          </Button>
        )}
        <Textarea
          aria-label={t("en.tutor.placeholder")}
          placeholder={t("en.tutor.placeholder")}
          className="max-h-32 min-h-10 flex-1"
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <Button type="submit" size="icon" aria-label={t("en.tutor.send")} disabled={!text.trim() || !!pending}>
          <Send />
        </Button>
      </form>
    </Card>
  );
}

function WritingCheck({ level }: { level: string }) {
  const t = useT();
  const [task, setTask] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [res, setRes] = useState<Extract<AiResult, { task: "writing_feedback" }> | null>(null);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-3">
        <Field label={t("en.tutor.writingTask")}>
          <Input value={task} onChange={(e) => setTask(e.target.value)} />
        </Field>
        <Field label={t("en.tutor.writingText")}>
          <Textarea className="min-h-56" value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <div className="flex items-center justify-between">
          <span className="text-xs tabular-nums text-muted-foreground">{t("en.wordsCount", { n: words })}</span>
          <Button
            disabled={busy || words < 5}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const r = await callAi({ task: "writing_feedback", text, prompt: task, level });
                if (r.task === "writing_feedback") setRes(r);
              } catch (e) {
                setError(aiErrorKey(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : <PenLine />} {t("en.tutor.grade")}
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-amber-600">
            {t(error)}
          </p>
        )}
      </Card>
      <div>{res && <WritingFeedbackView f={res} />}</div>
    </div>
  );
}
