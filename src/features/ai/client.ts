"use client";
import { getSupabase } from "@/lib/supabase/client";
import { usePrefs } from "@/lib/stores";
import { toDateKey } from "@/lib/dates";
import { IS_STATIC_EXPORT } from "@/lib/base-path";
import type { AiRequest, AiResult } from "./prompts";

export class AiError extends Error {}

/** Call the server AI route with the user's session token (keys stay on the server). */
export async function callAi(req: Omit<AiRequest, "locale" | "today">): Promise<AiResult> {
  if (IS_STATIC_EXPORT) throw new AiError("notConfigured"); // no server on GitHub Pages
  if (typeof navigator !== "undefined" && !navigator.onLine) throw new AiError("offline");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const sb = getSupabase();
  if (sb) {
    const { data } = await sb.auth.getSession();
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  const res = await fetch("/api/ai", {
    method: "POST",
    headers,
    body: JSON.stringify({ ...req, locale: usePrefs.getState().locale, today: toDateKey() }),
  });
  if (res.status === 501) throw new AiError("notConfigured");
  if (res.status === 401) throw new AiError("needLogin");
  if (!res.ok) throw new AiError("error");
  return res.json();
}
