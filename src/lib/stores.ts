"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Locale, ThemePref } from "@/lib/types";
import type { SyncStatus } from "@/lib/sync/engine";

export type SessionMode = "loading" | "signed-out" | "local" | "cloud";

interface SessionState {
  mode: SessionMode;
  userId: string | null;
  email: string | null;
  syncStatus: SyncStatus;
  syncDetail?: string;
  set: (p: Partial<Omit<SessionState, "set">>) => void;
}
export const useSession = create<SessionState>((set) => ({
  mode: "loading",
  userId: null,
  email: null,
  syncStatus: "local",
  set: (p) => set(p),
}));

interface PrefsState {
  locale: Locale;
  theme: ThemePref;
  localModeChosen: boolean;
  setLocale: (l: Locale) => void;
  setTheme: (t: ThemePref) => void;
  setLocalModeChosen: (v: boolean) => void;
}
export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      locale: "vi",
      theme: "system",
      localModeChosen: false,
      setLocale: (locale) => set({ locale }),
      setTheme: (theme) => set({ theme }),
      setLocalModeChosen: (localModeChosen) => set({ localModeChosen }),
    }),
    { name: "lifeup-prefs" },
  ),
);

interface UiState {
  quickAdd: null | "task" | "note" | "habit" | "time";
  openQuickAdd: (k: UiState["quickAdd"]) => void;
}
export const useUi = create<UiState>((set) => ({
  quickAdd: null,
  openQuickAdd: (quickAdd) => set({ quickAdd }),
}));
