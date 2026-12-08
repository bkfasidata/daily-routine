"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n";
import { useRows } from "@/lib/hooks/use-data";
import { cn } from "@/lib/utils";

const TABS: { href: string; key: MessageKey }[] = [
  { href: "/english", key: "en.path" },
  { href: "/english/review", key: "en.review" },
  { href: "/english/vocab", key: "en.vocab" },
  { href: "/english/media", key: "en.mediaTab" },
  { href: "/english/tutor", key: "en.tutorTab" },
  { href: "/english/placement", key: "en.placement" },
];

export function EnglishTabs() {
  const t = useT();
  const path = usePathname();
  const active = (href: string) => (href === "/english" ? path === "/english" : path.startsWith(href));
  return (
    <nav className="flex gap-1 overflow-x-auto rounded-xl bg-muted p-1" aria-label={t("en.title")}>
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={active(tab.href) ? "page" : undefined}
          className={cn("shrink-0 rounded-lg px-3 py-1.5 text-sm", active(tab.href) ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}
        >
          {t(tab.key)}
        </Link>
      ))}
    </nav>
  );
}

/** All English rows for the signed-in user; undefined while loading. */
export function useEnglishData() {
  const progress = useRows("en_progress");
  const cards = useRows("flashcards");
  const reviews = useRows("flashcard_reviews");
  const placements = useRows("en_placement_results");
  const timeLogs = useRows("time_logs");
  if (!progress || !cards || !reviews || !placements || !timeLogs) return undefined;
  return { progress, cards, reviews, placements, timeLogs };
}

// ---------- text to speech ----------
const noop = () => () => {};
export function useTtsSupported() {
  return useSyncExternalStore(noop, () => typeof window !== "undefined" && "speechSynthesis" in window, () => false);
}

export type Accent = "en-GB" | "en-US";

export function speak(text: string, lang: Accent = "en-GB", rate = 1) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = rate;
  const voice = synth.getVoices().find((v) => v.lang.replace("_", "-") === lang) ?? synth.getVoices().find((v) => v.lang.startsWith("en"));
  if (voice) u.voice = voice;
  synth.speak(u);
  return true;
}

export function SpeakButton({ text, lang = "en-GB", rate = 1, label, size = "sm" }: { text: string; lang?: Accent; rate?: number; label?: string; size?: "sm" | "icon-sm" }) {
  const t = useT();
  const ok = useTtsSupported();
  return (
    <Button type="button" variant="outline" size={size} disabled={!ok} title={ok ? undefined : t("en.noTts")} aria-label={label ?? t("en.listen")} onClick={() => speak(text, lang, rate)}>
      <Volume2 />
      {size === "sm" && (label ?? t("en.listen"))}
    </Button>
  );
}

// ---------- speech recognition ----------
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useSpeechSupported() {
  return useSyncExternalStore(noop, () => recognitionCtor() !== null, () => false);
}

/** Browser speech-to-text (Chrome/Edge/Safari). Returns the transcript of what the user said. */
export function useRecognizer(lang: Accent = "en-US", onText?: (s: string) => void) {
  const cb = useRef(onText);
  useEffect(() => {
    cb.current = onText;
  });
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);

  useEffect(() => () => rec.current?.abort(), []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    rec.current?.abort();
    const r = new Ctor();
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      let s = "";
      for (let i = 0; i < e.results.length; i++) s += e.results[i][0].transcript;
      setTranscript(s.trim());
      cb.current?.(s.trim());
    };
    r.onerror = (e) => setError(e.error);
    r.onend = () => setListening(false);
    rec.current = r;
    setTranscript("");
    setError(null);
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
    }
  }, [lang]);

  const stop = useCallback(() => rec.current?.stop(), []);
  return { listening, transcript, setTranscript, error, start, stop };
}
