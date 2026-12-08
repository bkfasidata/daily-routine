import { getDB } from "@/lib/db/db";
import { detId, getCurrentUser, insert, remove, update } from "@/lib/db/repo";
import type { Attachment, LinkTarget, Note } from "@/lib/types";
import { getSupabase } from "@/lib/supabase/client";

export const MAX_ATTACHMENT = 25 * 1024 * 1024;

export function normalizeText(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

export function normalizeTag(raw: string): string {
  return raw.trim().replace(/^#/, "").replace(/\s+/g, "-").slice(0, 40).toLowerCase();
}

/** Accent-insensitive full-text match over title, body and tags; every term must appear. */
export function matchNote(n: Pick<Note, "title" | "content_md" | "tags">, query: string): boolean {
  const terms = normalizeText(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const hay = normalizeText(`${n.title} ${n.content_md} ${(n.tags ?? []).join(" ")}`);
  return terms.every((t) => (t.startsWith("#") ? (n.tags ?? []).map(normalizeText).includes(t.slice(1)) : hay.includes(t)));
}

/** Toggle the n-th markdown checkbox ("- [ ]" / "- [x]") in a note body. */
export function toggleChecklistItem(md: string, index: number): string {
  let i = -1;
  return md.replace(/^(\s*[-*+]\s+)\[( |x|X)\]/gm, (m, pre: string, mark: string) => {
    i++;
    if (i !== index) return m;
    return `${pre}[${mark === " " ? "x" : " "}]`;
  });
}

export function checklistProgress(md: string): { done: number; total: number } {
  const all = md.match(/^\s*[-*+]\s+\[( |x|X)\]/gm) ?? [];
  return { done: all.filter((x) => /\[(x|X)\]/.test(x)).length, total: all.length };
}

export async function createNote(data: Partial<Note> & { title: string; content_md: string }) {
  return insert("notes", {
    title: data.title.trim(),
    content_md: data.content_md,
    folder_id: data.folder_id ?? null,
    is_pinned: data.is_pinned ?? false,
    is_quick: data.is_quick ?? false,
    tags: (data.tags ?? []).map(normalizeTag).filter(Boolean),
  });
}
export async function updateNote(id: string, patch: Partial<Note>) {
  const p = { ...patch };
  if (p.tags) p.tags = [...new Set(p.tags.map(normalizeTag).filter(Boolean))];
  return update("notes", id, p);
}
export async function deleteNoteDeep(id: string) {
  const db = getDB();
  for (const l of await db.note_links.where("note_id").equals(id).toArray()) if (!l.deleted_at) await remove("note_links", l.id);
  for (const a of await db.attachments.where("note_id").equals(id).toArray()) if (!a.deleted_at) await deleteAttachment(a);
  return remove("notes", id);
}

export async function addFolder(name: string, color: string | null = null) {
  if (!name.trim()) throw new Error("name");
  return insert("note_folders", { name: name.trim().slice(0, 80), color, sort_order: Date.now() % 1_000_000 });
}
export async function renameFolder(id: string, name: string) {
  return update("note_folders", id, { name: name.trim().slice(0, 80) });
}
/** Deleting a folder keeps its notes (they become unfiled). */
export async function deleteFolder(id: string) {
  const db = getDB();
  for (const n of await db.notes.where("folder_id").equals(id).toArray()) if (!n.deleted_at) await update("notes", n.id, { folder_id: null });
  return remove("note_folders", id);
}

export async function linkNote(noteId: string, type: LinkTarget, targetId: string) {
  const id = await detId(`link|${noteId}|${type}|${targetId}`);
  const ex = await getDB().note_links.get(id);
  if (ex) return update("note_links", id, { deleted_at: null });
  return insert("note_links", { id, note_id: noteId, target_type: type, target_id: targetId });
}
export async function unlinkNote(linkId: string) {
  return remove("note_links", linkId);
}

export function attachmentKind(mime: string): Attachment["kind"] {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  return "file";
}

/** Keep the bytes on this device right away; the sync engine uploads them to Storage when signed in. */
export async function addAttachment(noteId: string | null, file: Blob, name: string) {
  if (file.size > MAX_ATTACHMENT) throw new Error("tooLarge");
  const mime = file.type || "application/octet-stream";
  const row = await insert("attachments", { note_id: noteId, name: name.slice(0, 200), mime, size: file.size, kind: attachmentKind(mime), storage_path: null });
  await getDB().blobs.put({ id: row.id, blob: file, uploaded: false });
  return row;
}

export async function deleteAttachment(a: Attachment) {
  const sb = getSupabase();
  if (sb && a.storage_path) await sb.storage.from("attachments").remove([a.storage_path]).catch(() => {});
  await getDB().blobs.delete(a.id);
  return remove("attachments", a.id);
}

/** Local bytes, or download them from Storage (then cache). */
export async function getAttachmentBlob(a: Attachment): Promise<Blob | null> {
  const db = getDB();
  const hit = await db.blobs.get(a.id);
  if (hit) return hit.blob;
  const sb = getSupabase();
  if (!sb || !a.storage_path) return null;
  const { data, error } = await sb.storage.from("attachments").download(a.storage_path);
  if (error || !data) return null;
  await db.blobs.put({ id: a.id, blob: data, uploaded: true });
  return data;
}

/** Upload blobs saved while offline / before sign-in. Called by the sync engine. */
export async function uploadPendingBlobs(): Promise<number> {
  const sb = getSupabase();
  const uid = getCurrentUser();
  if (!sb || uid === "local") return 0;
  const db = getDB();
  const all = await db.blobs.filter((b) => !b.uploaded).toArray();
  let n = 0;
  for (const b of all) {
    const row = await db.attachments.get(b.id);
    if (!row || row.deleted_at) {
      await db.blobs.delete(b.id);
      continue;
    }
    const path = `${uid}/${row.id}`;
    const { error } = await sb.storage.from("attachments").upload(path, b.blob, { upsert: true, contentType: row.mime });
    if (error) throw new Error(`upload: ${error.message}`);
    await db.blobs.put({ ...b, uploaded: true });
    await update("attachments", row.id, { storage_path: path });
    n++;
  }
  return n;
}
