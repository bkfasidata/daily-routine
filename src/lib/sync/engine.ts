import type { SupabaseClient, RealtimeChannel } from "@supabase/supabase-js";
import { getDB } from "@/lib/db/db";
import { LOCAL_USER, onLocalWrite } from "@/lib/db/repo";
import { SYNC_TABLES, type TableName } from "@/lib/types";
import { uuidv5 } from "@/lib/uuid";

export type SyncStatus = "idle" | "syncing" | "offline" | "error" | "local";
type StatusListener = (s: SyncStatus, detail?: string) => void;

const PAGE = 500;
/** Re-read a small window to cover rows committed slightly out of order on the server. */
const OVERLAP_MS = 5000;

function metaKey(table: TableName) {
  return `pulled:${table}`;
}

/**
 * Push: send every row with a pending outbox entry (latest local state wins, edits collapse).
 * Rows are upserted; the server sets updated_at and enforces RLS.
 */
export async function pushOutbox(sb: SupabaseClient): Promise<number> {
  const db = getDB();
  const entries = await db.outbox.orderBy("seq").toArray();
  if (entries.length === 0) return 0;
  const maxSeq = entries[entries.length - 1].seq!;
  const byTable = new Map<TableName, Set<string>>();
  for (const e of entries) {
    if (!byTable.has(e.table)) byTable.set(e.table, new Set());
    byTable.get(e.table)!.add(e.row_id);
  }
  let pushed = 0;
  // parents before children so foreign keys hold
  for (const table of SYNC_TABLES) {
    const ids = byTable.get(table);
    if (!ids) continue;
    const rows = (await db.table(table).bulkGet([...ids])).filter(Boolean) as Record<string, unknown>[];
    const payload = rows
      .filter((r) => r.user_id !== LOCAL_USER)
      .map((r) => {
        const rest = { ...r };
        delete rest.updated_at; // server-owned
        delete rest.search_vector; // generated column
        return rest;
      });
    if (payload.length === 0) continue;
    const { error } = await sb.from(table).upsert(payload, { onConflict: "id" });
    if (error) throw new Error(`${table}: ${error.message}`);
    pushed += payload.length;
  }
  await db.outbox.where("seq").belowOrEqual(maxSeq).delete();
  return pushed;
}

/** Pull rows changed on the server since the last pull; local rows with unsent edits are kept. */
export async function pullChanges(sb: SupabaseClient, userId: string): Promise<number> {
  const db = getDB();
  let total = 0;
  for (const table of SYNC_TABLES) {
    const meta = await db.meta.get(metaKey(table));
    let since = (meta?.value as string | undefined) ?? "1970-01-01T00:00:00Z";
    for (let guard = 0; guard < 200; guard++) {
      const sinceWithOverlap = new Date(Date.parse(since) - OVERLAP_MS).toISOString();
      const { data, error } = await sb
        .from(table)
        .select("*")
        .eq("user_id", userId)
        .gt("updated_at", sinceWithOverlap)
        .order("updated_at", { ascending: true })
        .limit(PAGE);
      if (error) throw new Error(`${table}: ${error.message}`);
      if (!data || data.length === 0) break;
      const pending = new Set((await db.outbox.where("table").equals(table).toArray()).map((e) => e.row_id));
      const incoming = data.filter((r) => !pending.has(r.id as string));
      if (incoming.length) await db.table(table).bulkPut(incoming);
      total += incoming.length;
      const newest = data[data.length - 1].updated_at as string;
      if (newest === since || data.length < PAGE) {
        since = newest;
        break;
      }
      since = newest;
    }
    await db.meta.put({ key: metaKey(table), value: since });
  }
  return total;
}

/** New id for a row whose id is derived from (user, key), see repo.detId. */
async function remapId(table: TableName, r: Record<string, unknown>, userId: string): Promise<string> {
  const k = (key: string) => uuidv5(`${userId}|${key}`);
  switch (table) {
    case "profiles":
      return userId;
    case "categories":
      return r.kind !== "custom" ? k(`cat|${r.kind}`) : (r.id as string);
    case "xp_events": {
      const meta = (r.meta ?? {}) as { k?: string };
      return k(`xp|${r.event_type}|${r.source_id}|${meta.k ?? r.event_date}`);
    }
    case "habit_logs":
      return k(`hlog|${r.habit_id}|${r.log_date}`);
    case "task_occurrences":
      return k(`occ|${r.task_id}|${r.occurrence_date}`);
    case "rest_days":
      return k(`rest|${r.date}`);
    case "user_achievements":
      return k(`ach|${r.code}`);
    case "en_progress":
      return k(`enp|${r.lesson_id}`);
    case "flashcards":
      return r.word_id ? k(`fc|${r.word_id}`) : (r.id as string);
    case "en_podcast_feeds":
      return k(`pf|${r.url}`);
    case "en_media":
      return k(`med|${r.kind}|${r.external_key}`);
    case "personal_records":
      return k(`pr|${r.exercise_id}|${r.type}`);
    case "note_links":
      return k(`link|${r.note_id}|${r.target_type}|${r.target_id}`);
    default:
      return r.id as string;
  }
}

/** When a local-only user signs in: give their local rows to the account and queue them all. */
export async function adoptLocalData(userId: string) {
  const db = getDB();
  const owner = (await db.meta.get("owner"))?.value as string | undefined;
  if (owner && owner !== LOCAL_USER && owner !== userId) {
    // a different account used this device before: start clean
    await Promise.all([...SYNC_TABLES.map((t) => db.table(t).clear()), db.outbox.clear(), db.meta.clear()]);
  }
  // compute new ids first: only Dexie calls may be awaited inside a Dexie transaction
  const catMap = new Map<string, string>();
  const cardMap = new Map<string, string>();
  const plan: Array<{ t: TableName; oldId: string; row: Record<string, unknown> }> = [];
  for (const t of SYNC_TABLES) {
    const rows = await db.table(t).where("user_id").equals(LOCAL_USER).toArray();
    for (const r of rows) {
      const id = await remapId(t, r, userId);
      if (t === "categories" && id !== r.id) catMap.set(r.id, id);
      if (t === "flashcards" && id !== r.id) cardMap.set(r.id, id);
      plan.push({ t, oldId: r.id, row: { ...r, id, user_id: userId } });
    }
  }
  for (const p of plan) {
    const cat = p.row.category_id as string | undefined;
    if ((p.t === "tasks" || p.t === "time_logs") && cat && catMap.has(cat)) p.row.category_id = catMap.get(cat);
    const card = p.row.flashcard_id as string | undefined;
    if (p.t === "flashcard_reviews" && card && cardMap.has(card)) p.row.flashcard_id = cardMap.get(card);
  }
  await db.transaction("rw", [...SYNC_TABLES.map((t) => db.table(t)), db.outbox], async () => {
    for (const p of plan) {
      if (p.oldId !== p.row.id) await db.table(p.t).delete(p.oldId);
      await db.table(p.t).put(p.row);
      await db.outbox.add({ table: p.t, row_id: p.row.id as string, queued_at: new Date().toISOString() });
    }
  });
  await db.meta.put({ key: "owner", value: userId });
}

export class SyncEngine {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private interval: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private again = false;
  private channel: RealtimeChannel | null = null;
  private unsub: (() => void) | null = null;
  private listeners = new Set<StatusListener>();
  status: SyncStatus = "idle";
  lastSyncedAt: string | null = null;

  constructor(private sb: SupabaseClient, private userId: string) {}

  onStatus(fn: StatusListener) {
    this.listeners.add(fn);
    fn(this.status);
    return () => this.listeners.delete(fn);
  }
  private set(s: SyncStatus, detail?: string) {
    this.status = s;
    this.listeners.forEach((fn) => fn(s, detail));
  }

  start() {
    this.unsub = onLocalWrite(() => this.schedule(800));
    window.addEventListener("online", this.onOnline);
    window.addEventListener("focus", this.onOnline);
    this.interval = setInterval(() => this.schedule(0), 60_000);
    this.channel = this.sb
      .channel(`lifeup-${this.userId}`)
      .on("postgres_changes", { event: "*", schema: "public", filter: `user_id=eq.${this.userId}` }, () => this.schedule(500))
      .subscribe();
    this.schedule(0);
  }

  stop() {
    this.unsub?.();
    window.removeEventListener("online", this.onOnline);
    window.removeEventListener("focus", this.onOnline);
    if (this.interval) clearInterval(this.interval);
    if (this.timer) clearTimeout(this.timer);
    if (this.channel) this.sb.removeChannel(this.channel);
  }

  private onOnline = () => this.schedule(0);

  schedule(delay: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), delay);
  }

  async run() {
    if (this.running) {
      this.again = true;
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      this.set("offline");
      return;
    }
    this.running = true;
    this.set("syncing");
    try {
      await pushOutbox(this.sb);
      const { uploadPendingBlobs } = await import("@/features/notes/lib/notes-service");
      if ((await uploadPendingBlobs()) > 0) await pushOutbox(this.sb);
      await pullChanges(this.sb, this.userId);
      this.lastSyncedAt = new Date().toISOString();
      this.set("idle");
    } catch (e) {
      this.set(navigator.onLine ? "error" : "offline", e instanceof Error ? e.message : String(e));
      this.schedule(15_000);
    } finally {
      this.running = false;
      if (this.again) {
        this.again = false;
        this.schedule(200);
      }
    }
  }
}
