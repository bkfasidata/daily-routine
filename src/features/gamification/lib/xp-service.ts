import { getDB } from "@/lib/db/db";
import { detId, getCurrentUser, insert, update } from "@/lib/db/repo";
import type { XpEvent } from "@/lib/types";
import { applyCap, DEFAULT_XP_RULES, type XpEventType } from "./rules";

export function xpEventKey(type: string, sourceId: string, date: string) {
  return `xp|${type}|${sourceId}|${date}`;
}

export interface AwardInput {
  type: XpEventType;
  sourceId: string;
  date: string; // yyyy-MM-dd
  xp: number; // before the daily cap
  /** Part of the idempotency key; defaults to `date`. Use "once" for things that can only ever be completed once. */
  keyDate?: string;
  dailyCap?: number | null;
  meta?: Record<string, unknown>;
}

/**
 * Grant XP for an action exactly once. The row id is derived from (type, source, date),
 * so marking the same thing done twice, or on two devices, can never add XP twice.
 * Returns the XP granted by this call (0 if already granted).
 */
export async function awardXp(input: AwardInput): Promise<number> {
  const k = input.keyDate ?? input.date;
  const id = await detId(xpEventKey(input.type, input.sourceId, k));
  const meta = { ...(input.meta ?? {}), k };
  const db = getDB();
  const existing = await db.xp_events.get(id);
  if (existing && !existing.deleted_at) return 0;

  const cap = input.dailyCap === undefined ? DEFAULT_XP_RULES[input.type]?.dailyCap ?? null : input.dailyCap;
  const sameDay = await db.xp_events.where("event_date").equals(input.date).toArray();
  const used = sameDay
    .filter((e) => !e.deleted_at && e.event_type === input.type && e.user_id === getCurrentUser() && e.id !== id)
    .reduce((s, e) => s + e.xp, 0);
  const xp = applyCap(input.xp, used, cap);

  if (existing) {
    await update("xp_events", id, { deleted_at: null, xp, event_date: input.date, meta } as Partial<XpEvent>);
  } else {
    await insert("xp_events", {
      id,
      event_type: input.type,
      source_id: input.sourceId,
      event_date: input.date,
      xp,
      meta,
    });
  }
  return xp;
}

/** Take back XP when the user un-marks an action. */
export async function revokeXp(type: XpEventType, sourceId: string, keyDate: string): Promise<number> {
  const id = await detId(xpEventKey(type, sourceId, keyDate));
  const existing = await getDB().xp_events.get(id);
  if (!existing || existing.deleted_at) return 0;
  await update("xp_events", id, { deleted_at: new Date().toISOString() } as Partial<XpEvent>);
  return existing.xp;
}
