"use client";
import { useCallback } from "react";
import { vi as viLocale, enUS } from "date-fns/locale";
import { usePrefs } from "@/lib/stores";
import { messages, type Messages } from "./messages";
import type { Locale } from "@/lib/types";

type Join<K, P> = K extends string ? (P extends string ? `${K}.${P}` : never) : never;
type Paths<T> = { [K in keyof T]: T[K] extends string ? K & string : Join<K & string, Paths<T[K]>> }[keyof T];
export type MessageKey = Paths<Messages>;

export function translate(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const parts = key.split(".");
  let cur: unknown = messages[locale];
  for (const p of parts) cur = (cur as Record<string, unknown>)?.[p];
  let s = typeof cur === "string" ? cur : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}

export function useT() {
  const locale = usePrefs((s) => s.locale);
  return useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars), [locale]);
}

export function useDateLocale() {
  const locale = usePrefs((s) => s.locale);
  return locale === "vi" ? viLocale : enUS;
}
