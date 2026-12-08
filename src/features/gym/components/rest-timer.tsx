"use client";
import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus, TimerReset, X } from "lucide-react";
import { toast } from "sonner";
import { translate, useT } from "@/lib/i18n";
import { usePrefs } from "@/lib/stores";
import { formatRest } from "../lib/gym-logic";

interface RestState {
  endsAt: number | null;
  total: number;
  start: (sec: number) => void;
  add: (sec: number) => void;
  stop: () => void;
}
/** Persisted so the countdown survives navigation and reloads. */
export const useRest = create<RestState>()(
  persist(
    (set, get) => ({
      endsAt: null,
      total: 0,
      start: (sec) => set(sec > 0 ? { endsAt: Date.now() + sec * 1000, total: sec } : { endsAt: null, total: 0 }),
      add: (sec) => {
        const { endsAt, total } = get();
        if (!endsAt) return;
        const next = Math.max(Date.now() + 1000, endsAt + sec * 1000);
        set({ endsAt: next, total: Math.max(1, total + sec) });
      },
      stop: () => set({ endsAt: null, total: 0 }),
    }),
    { name: "lifeup-rest" },
  ),
);

function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [0, 0.25, 0.5].forEach((d) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.15, ctx.currentTime + d);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + d + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + d);
      o.stop(ctx.currentTime + d + 0.2);
    });
    setTimeout(() => void ctx.close(), 1200);
  } catch {
    /* audio may be blocked; the toast still shows */
  }
}

/** Floating countdown shown on every page while a rest is running. */
export function RestTimerBar() {
  const t = useT();
  const { endsAt, total, add, stop } = useRest();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= endsAt) {
        useRest.getState().stop();
        beep();
        navigator.vibrate?.([200, 100, 200]);
        toast.success(translate(usePrefs.getState().locale, "gym.restOver"));
      }
    }, 250);
    return () => clearInterval(id);
  }, [endsAt]);
  const left = endsAt ? Math.max(0, (endsAt - now) / 1000) : 0;
  const pct = total ? Math.min(1, left / total) : 0;
  return (
    <AnimatePresence>
      {endsAt && (
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          role="timer"
          aria-label={t("gym.restTimer")}
          className="fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-md items-center gap-3 overflow-hidden rounded-2xl border border-border bg-card/95 p-3 shadow-xl backdrop-blur md:bottom-6"
        >
          <div className="absolute inset-x-0 bottom-0 h-1 bg-muted">
            <div className="h-full bg-red-500 transition-[width] duration-200" style={{ width: `${pct * 100}%` }} />
          </div>
          <TimerReset className="size-5 text-red-500" />
          <div className="flex-1">
            <p className="text-xs text-muted-foreground">{t("gym.restTimer")}</p>
            <p className="text-2xl font-bold tabular-nums" data-testid="rest-left">{formatRest(left)}</p>
          </div>
          <button className="rounded-xl border border-border p-2 hover:bg-muted" onClick={() => add(-15)} aria-label="-15s">
            <Minus className="size-4" />
          </button>
          <button className="rounded-xl border border-border p-2 hover:bg-muted" onClick={() => add(15)} aria-label="+15s">
            <Plus className="size-4" />
          </button>
          <button className="rounded-xl bg-muted px-3 py-2 text-sm font-medium" onClick={stop}>
            <X className="mr-1 inline size-4" />
            {t("gym.skip")}
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
