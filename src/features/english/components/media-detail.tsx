"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, ExternalLink, Loader2, Pencil, Plus, RotateCcw, RotateCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { notifyXp } from "@/components/app/xp-toast";
import { callAi } from "@/features/ai/client";
import type { AiResult } from "@/features/ai/prompts";
import { aiErrorKey } from "@/features/notes/components/ai-panel";
import { useProfile, useRows } from "@/lib/hooks/use-data";
import { useT, type MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { EnMedia } from "@/lib/types";
import { WORDS } from "../content/vocab";
import { addWordCard } from "../lib/english-service";
import { formatClock, sentenceAround, tokenize } from "../lib/media";
import { addMediaWord, recordListening, saveMediaText, setMediaDone } from "../lib/media-service";
import { EnglishTabs, SpeakButton } from "./shared";

const WORD_INDEX = new Map(WORDS.map((w) => [w.word.toLowerCase(), w]));
const FLUSH_EVERY = 15; // seconds

/** Counts real listening time (ignores seeks) and saves it every 15 s and when playback stops. */
function useListenTracker(m: EnMedia | undefined) {
  const acc = useRef(0);
  const pos = useRef(0);
  const media = useRef(m);
  useEffect(() => {
    media.current = m;
  });
  const flush = async () => {
    const cur = media.current;
    const sec = acc.current;
    acc.current = 0;
    if (!cur || (sec <= 0 && Math.abs(pos.current - cur.position_sec) < 1)) return;
    const gained = await recordListening(cur, pos.current, sec);
    notifyXp(gained);
  };
  const tick = (deltaSec: number, position: number) => {
    pos.current = position;
    if (deltaSec > 0 && deltaSec < 3) acc.current += deltaSec;
    if (acc.current >= FLUSH_EVERY) void flush();
  };
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });
  useEffect(() => () => void flushRef.current(), []);
  return { tick, flush };
}

export function MediaDetail({ id }: { id: string }) {
  const t = useT();
  const rows = useRows("en_media");
  const m = rows?.find((r) => r.id === id);
  const tracker = useListenTracker(m);
  if (!rows) return <Skeleton className="h-96 rounded-3xl" />;
  if (!m) return <EmptyState text="404" action={<Link href="/english/media">{t("en.media.title")}</Link>} />;
  const resume = m.position_sec; // players read it only when they load

  return (
    <div className="space-y-4">
      <EnglishTabs />
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon-sm" aria-label={t("en.media.title")}>
          <Link href="/english/media">
            <ArrowLeft />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold">{m.title}</h1>
          <p className="truncate text-xs text-muted-foreground">{m.source}</p>
        </div>
        <Button variant={m.status === "done" ? "secondary" : "outline"} size="sm" aria-pressed={m.status === "done"} onClick={() => setMediaDone(m, m.status !== "done")}>
          <Check /> {m.status === "done" ? t("en.media.done") : t("en.media.markDone")}
        </Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          {m.kind === "video" ? <YouTubePlayer videoId={m.external_key} start={resume} onTick={tracker.tick} onStop={tracker.flush} onEnded={() => setMediaDone(m, true)} /> : <AudioPlayer m={m} start={resume} onTick={tracker.tick} onStop={tracker.flush} onEnded={() => setMediaDone(m, true)} />}
          <a href={m.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline">
            <ExternalLink className="size-3" /> {t("en.media.openOriginal")}
          </a>
          <NotesBox m={m} />
        </div>
        <div className="lg:col-span-5">
          <Transcript m={m} />
        </div>
      </div>
    </div>
  );
}

// ---------- YouTube IFrame Player API ----------
interface YTPlayer {
  getCurrentTime(): number;
  getPlayerState(): number;
  destroy(): void;
}
interface YTNamespace {
  Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
}
let ytPromise: Promise<YTNamespace> | null = null;
function loadYouTube(): Promise<YTNamespace> {
  const w = window as unknown as { YT?: YTNamespace & { loaded?: number }; onYouTubeIframeAPIReady?: () => void };
  if (w.YT?.Player) return Promise.resolve(w.YT);
  ytPromise ??= new Promise((resolve, reject) => {
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(w.YT!);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => {
      ytPromise = null;
      reject(new Error("yt_load"));
    };
    document.head.appendChild(s);
  });
  return ytPromise;
}

function YouTubePlayer({ videoId, start, onTick, onStop, onEnded }: { videoId: string; start: number; onTick: (d: number, p: number) => void; onStop: () => void; onEnded: () => void }) {
  const t = useT();
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const cbs = useRef({ onTick, onStop, onEnded });
  useEffect(() => {
    cbs.current = { onTick, onStop, onEnded };
  });

  useEffect(() => {
    let player: YTPlayer | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let last = 0;
    let cancelled = false;
    loadYouTube()
      .then((YT) => {
        if (cancelled || !host.current) return;
        const el = document.createElement("div");
        host.current.appendChild(el);
        player = new YT.Player(el, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: { start: Math.floor(start), rel: 0, cc_load_policy: 1, cc_lang_pref: "en", hl: "en", playsinline: 1 },
          events: {
            onStateChange: (e: { data: number }) => {
              if (e.data === YT.PlayerState.PLAYING) {
                last = Date.now();
                timer ??= setInterval(() => {
                  const now = Date.now();
                  cbs.current.onTick((now - last) / 1000, player!.getCurrentTime());
                  last = now;
                }, 1000);
              } else {
                if (timer) clearInterval(timer);
                timer = null;
                if (player) cbs.current.onTick(0, player.getCurrentTime());
                cbs.current.onStop();
                if (e.data === YT.PlayerState.ENDED) cbs.current.onEnded();
              }
            },
          },
        });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      player?.destroy();
    };
    // the player is created once per video; `start` is only read at creation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-black">
      <div ref={host} className="aspect-video w-full [&>iframe]:size-full" data-testid="yt-player" />
      {failed && <p className="p-3 text-center text-sm text-white/80">{t("en.media.offlinePlayer")}</p>}
      {start > 5 && <p className="px-3 py-1 text-[11px] text-white/60">{t("en.media.resumeAt", { t: formatClock(start) })}</p>}
    </div>
  );
}

const SPEEDS = [0.75, 0.9, 1, 1.25, 1.5];

function AudioPlayer({ m, start, onTick, onStop, onEnded }: { m: EnMedia; start: number; onTick: (d: number, p: number) => void; onStop: () => void; onEnded: () => void }) {
  const t = useT();
  const audio = useRef<HTMLAudioElement>(null);
  const last = useRef<number | null>(null);
  const [rate, setRate] = useState(1);
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-3">
        {m.thumbnail && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.thumbnail} alt="" className="size-16 rounded-xl object-cover" referrerPolicy="no-referrer" />
        )}
        <p className="line-clamp-2 flex-1 text-sm font-medium">{m.title}</p>
      </div>
      <audio
        ref={audio}
        src={m.audio_url ?? undefined}
        controls
        preload="metadata"
        className="w-full"
        data-testid="audio"
        onLoadedMetadata={(e) => {
          if (start > 0 && start < (e.currentTarget.duration || Infinity) - 5) e.currentTarget.currentTime = start;
          e.currentTarget.playbackRate = rate;
        }}
        onPlay={(e) => (last.current = e.currentTarget.currentTime)}
        onTimeUpdate={(e) => {
          const cur = e.currentTarget.currentTime;
          if (last.current !== null && !e.currentTarget.paused) onTick((cur - last.current) / rate, cur);
          last.current = cur;
        }}
        onSeeking={() => (last.current = null)}
        onSeeked={(e) => (last.current = e.currentTarget.currentTime)}
        onPause={(e) => {
          onTick(0, e.currentTarget.currentTime);
          onStop();
        }}
        onEnded={onEnded}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon-sm" aria-label={t("en.media.back15")} onClick={() => audio.current && (audio.current.currentTime = Math.max(0, audio.current.currentTime - 15))}>
          <RotateCcw />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label={t("en.media.fwd15")} onClick={() => audio.current && (audio.current.currentTime += 15)}>
          <RotateCw />
        </Button>
        <span className="ml-2 text-xs text-muted-foreground">{t("en.media.speed")}</span>
        {SPEEDS.map((s) => (
          <button
            key={s}
            aria-pressed={rate === s}
            onClick={() => {
              setRate(s);
              if (audio.current) audio.current.playbackRate = s;
            }}
            className={cn("rounded-lg px-2 py-1 text-xs tabular-nums", rate === s ? "bg-primary text-primary-foreground" : "bg-muted")}
          >
            {s}×
          </button>
        ))}
      </div>
      {start > 5 && <p className="text-[11px] text-muted-foreground">{t("en.media.resumeAt", { t: formatClock(start) })}</p>}
    </Card>
  );
}

function NotesBox({ m }: { m: EnMedia }) {
  const t = useT();
  const [notes, setNotes] = useState(m.notes ?? "");
  return (
    <Card>
      <Field label={t("en.media.notes")}>
        <Textarea className="min-h-28" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (m.notes ?? "") && saveMediaText(m.id, { notes: notes || null })} />
      </Field>
    </Card>
  );
}

function Transcript({ m }: { m: EnMedia }) {
  const t = useT();
  const profile = useProfile();
  const [editing, setEditing] = useState(!m.transcript);
  const [draft, setDraft] = useState(m.transcript ?? "");
  const [pick, setPick] = useState<{ word: string; context: string } | null>(null);
  const [vocab, setVocab] = useState<Extract<AiResult, { task: "media_vocab" }>["words"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const text = m.transcript ?? "";
  const tokens = useMemo(() => tokenize(text), [text]);

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">{t("en.media.transcript")}</p>
        {editing ? (
          <Button
            size="sm"
            onClick={async () => {
              await saveMediaText(m.id, { transcript: draft.trim() || null });
              setEditing(!draft.trim());
            }}
          >
            <Check /> {t("en.media.readMode")}
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            <Pencil /> {t("en.media.edit")}
          </Button>
        )}
      </div>
      {editing ? (
        <>
          <p className="text-xs text-muted-foreground">{t("en.media.transcriptHint")}</p>
          <Textarea aria-label={t("en.media.transcript")} className="min-h-64 font-mono text-xs" value={draft} onChange={(e) => setDraft(e.target.value)} />
        </>
      ) : (
        <div className="max-h-[28rem] overflow-y-auto whitespace-pre-wrap text-sm leading-7" data-testid="transcript">
          {tokens.map((tok, i) =>
            tok.word ? (
              <button key={i} onClick={() => setPick({ word: tok.t, context: sentenceAround(text, tok.start) })} className={cn("rounded px-px hover:bg-primary/15", WORD_INDEX.has(tok.t.toLowerCase()) && "underline decoration-primary/50 decoration-dotted underline-offset-4")}>
                {tok.t}
              </button>
            ) : (
              <span key={i}>{tok.t}</span>
            ),
          )}
        </div>
      )}
      {!editing && text && (
        <div className="space-y-2 border-t border-border pt-3">
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const r = await callAi({ task: "media_vocab", text: text.slice(0, 19_000), level: profile?.cefr_level ?? "B1" });
                if (r.task === "media_vocab") setVocab(r.words);
              } catch (e) {
                setError(aiErrorKey(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} {t("en.media.aiVocab")}
          </Button>
          {error && (
            <p role="alert" className="text-xs text-amber-600">
              {t(error)}
            </p>
          )}
          {vocab && (
            <ul className="space-y-1" data-testid="ai-vocab">
              {vocab.map((w) => (
                <VocabRow key={w.word} m={m} w={w} />
              ))}
            </ul>
          )}
        </div>
      )}
      <Dialog open={!!pick} onOpenChange={(o) => !o && setPick(null)} title={pick?.word ?? ""}>
        {pick && <WordPick key={pick.word + pick.context} m={m} word={pick.word} context={pick.context} onDone={() => setPick(null)} />}
      </Dialog>
    </Card>
  );
}

function VocabRow({ m, w }: { m: EnMedia; w: { word: string; meaning_vi: string; example: string } }) {
  const t = useT();
  const [added, setAdded] = useState(false);
  return (
    <li className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-muted">
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <span className="font-semibold">{w.word}</span> · {w.meaning_vi}
        </p>
        <p className="truncate text-xs italic text-muted-foreground">{w.example}</p>
      </div>
      <Button
        size="icon-sm"
        variant={added ? "secondary" : "outline"}
        disabled={added}
        aria-label={added ? t("en.media.added") : t("en.media.addWord")}
        onClick={async () => {
          await addMediaWord(m, w.word, w.meaning_vi, w.example);
          setAdded(true);
        }}
      >
        {added ? <Check /> : <Plus />}
      </Button>
    </li>
  );
}

function WordPick({ m, word, context, onDone }: { m: EnMedia; word: string; context: string; onDone: () => void }) {
  const t = useT();
  const profile = useProfile();
  const known = WORD_INDEX.get(word.toLowerCase());
  const [meaning, setMeaning] = useState(known ? known.vi : "");
  const [explain, setExplain] = useState<Extract<AiResult, { task: "explain_word" }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <SpeakButton text={word} />
        {known && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{t("en.media.inDictionary")}</span>}
      </div>
      {known && (
        <p className="text-sm">
          {known.ipaUk} · {known.def}
        </p>
      )}
      <p className="rounded-xl bg-muted/60 p-3 text-sm italic">
        <span className="not-italic text-xs text-muted-foreground">{t("en.media.context")}: </span>
        {context}
      </p>
      {!known && (
        <>
          <Field label={t("en.media.meaning")}>
            <Input value={meaning} onChange={(e) => setMeaning(e.target.value)} />
          </Field>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const r = await callAi({ task: "explain_word", text: word, prompt: context, level: profile?.cefr_level ?? "B1" });
                if (r.task === "explain_word") {
                  setExplain(r);
                  if (!meaning) setMeaning(r.meaning_vi);
                }
              } catch (e) {
                setError(aiErrorKey(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} {t("en.media.explainAi")}
          </Button>
          {error && <p className="text-xs text-amber-600">{t(error)}</p>}
          {explain && (
            <div className="space-y-1 text-sm">
              {explain.ipa && <p className="text-muted-foreground">{explain.ipa}</p>}
              <p>{explain.explanation}</p>
              {explain.examples.map((x) => (
                <p key={x} className="italic text-muted-foreground">
                  {x}
                </p>
              ))}
            </div>
          )}
        </>
      )}
      <Button
        className="w-full"
        disabled={!known && !meaning.trim()}
        onClick={async () => {
          if (known) await addWordCard(known.id, m.kind === "video" ? "video" : "podcast", m.id);
          else await addMediaWord(m, word, meaning.trim(), context);
          onDone();
        }}
      >
        <Plus /> {t("en.media.addWord")}
      </Button>
    </div>
  );
}
