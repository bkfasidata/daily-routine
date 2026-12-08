"use client";
import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/lib/stores";

interface SpeechResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
}

function getCtor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Web Speech API dictation: final phrases are passed to `onText`; interim text is exposed for display. */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const ref = useRef<Recognition | null>(null);
  const cb = useRef(onText);
  useEffect(() => {
    cb.current = onText;
  }, [onText]);
  useEffect(() => () => ref.current?.stop(), []);

  const supported = getCtor() !== null;

  function start(): boolean {
    const Ctor = getCtor();
    if (!Ctor) return false;
    const r = new Ctor();
    r.lang = usePrefs.getState().locale === "vi" ? "vi-VN" : "en-US";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let tmp = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) cb.current(res[0].transcript.trim());
        else tmp += res[0].transcript;
      }
      setInterim(tmp);
    };
    r.onend = () => {
      setListening(false);
      setInterim("");
      ref.current = null;
    };
    r.onerror = () => r.stop();
    ref.current = r;
    r.start();
    setListening(true);
    return true;
  }
  function stop() {
    ref.current?.stop();
  }
  return { supported, listening, interim, start, stop };
}
