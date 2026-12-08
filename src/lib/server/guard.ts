import { createClient } from "@supabase/supabase-js";

// Server-only helpers shared by API routes. Nothing here is sent to the browser.

const WINDOW_MS = 10 * 60_000;
const buckets = new Map<string, number[]>();

/** Sliding-window limit per user and route group. */
export function rateLimited(key: string, max: number, windowMs = WINDOW_MS) {
  const now = Date.now();
  const list = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  buckets.set(key, list);
  return list.length > max;
}

/**
 * The signed-in user's id from the Supabase access token.
 * Without Supabase configured (single-user local install) returns "local" when `allowLocal` is true.
 */
export async function requestUser(req: Request, allowLocal: boolean): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return allowLocal ? "local" : null;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const sb = createClient(url, anon, { auth: { persistSession: false } });
  const { data } = await sb.auth.getUser(token);
  return data.user?.id ?? null;
}
