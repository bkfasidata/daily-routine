import { getDB } from "./db";
import type { BaseRow, NewRow, TableMap, TableName } from "@/lib/types";

export const LOCAL_USER = "local";
let currentUserId: string = LOCAL_USER;
export function setCurrentUser(id: string) {
  currentUserId = id;
}
export function getCurrentUser() {
  return currentUserId;
}

type Listener = () => void;
const listeners = new Set<Listener>();
/** The sync engine listens here to push soon after a local write. */
export function onLocalWrite(fn: Listener) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notify() {
  listeners.forEach((fn) => fn());
}

/** Deterministic per-user id: the same (user, key) gives the same id on every device. */
export async function detId(key: string): Promise<string> {
  const { uuidv5 } = await import("@/lib/uuid");
  return uuidv5(`${currentUserId}|${key}`);
}

export function newId(): string {
  return crypto.randomUUID();
}

function table<T extends TableName>(name: T) {
  return getDB().table<TableMap[T], string>(name);
}

async function enqueue(name: TableName, rowId: string) {
  await getDB().outbox.add({ table: name, row_id: rowId, queued_at: new Date().toISOString() });
}

/** Insert a row (or fully replace one with the same id) and queue it for sync. */
export async function insert<T extends TableName>(name: T, data: NewRow<TableMap[T]>): Promise<TableMap[T]> {
  const now = new Date().toISOString();
  const row = {
    ...data,
    id: data.id ?? newId(),
    user_id: currentUserId,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  } as unknown as TableMap[T];
  const db = getDB();
  await db.transaction("rw", table(name), db.outbox, async () => {
    await table(name).put(row);
    await enqueue(name, row.id);
  });
  notify();
  return row;
}

export async function update<T extends TableName>(
  name: T,
  id: string,
  patch: Partial<Omit<TableMap[T], keyof BaseRow>> & { deleted_at?: string | null },
): Promise<TableMap[T] | undefined> {
  const db = getDB();
  let result: TableMap[T] | undefined;
  await db.transaction("rw", table(name), db.outbox, async () => {
    const existing = await table(name).get(id);
    if (!existing) return;
    result = { ...existing, ...patch, updated_at: new Date().toISOString() } as TableMap[T];
    await table(name).put(result);
    await enqueue(name, id);
  });
  if (result) notify();
  return result;
}

/** Soft delete so the deletion syncs to other devices. */
export async function remove(name: TableName, id: string) {
  return update(name, id, { deleted_at: new Date().toISOString() } as never);
}

export async function get<T extends TableName>(name: T, id: string): Promise<TableMap[T] | undefined> {
  const row = await table(name).get(id);
  return row && !row.deleted_at ? row : undefined;
}

/** All live rows of the current user. */
export async function all<T extends TableName>(name: T): Promise<TableMap[T][]> {
  const rows = await table(name).where("user_id").equals(currentUserId).toArray();
  return rows.filter((r) => !r.deleted_at);
}
