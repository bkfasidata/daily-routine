import { getDB } from "@/lib/db/db";
import { insert, remove, update } from "@/lib/db/repo";
import { toDateKey } from "@/lib/dates";
import type { Book, BookStatus, NewRow } from "@/lib/types";
import { awardXp, revokeXp } from "@/features/gamification/lib/xp-service";
import { getXpRules } from "@/features/gamification/lib/profile-rules";
import { focusXp } from "@/features/gamification/lib/rules";
import { pagesBetween } from "./reading-logic";

export async function addBook(input: Partial<NewRow<Book>> & { title: string }) {
  const title = input.title.trim();
  if (!title) throw new Error("title");
  const status: BookStatus = input.status ?? "want";
  return insert("books", {
    title,
    authors: input.authors?.trim() || null,
    isbn: input.isbn ?? null,
    ol_key: input.ol_key ?? null,
    cover_url: input.cover_url ?? null,
    total_pages: input.total_pages && input.total_pages > 0 ? Math.round(input.total_pages) : null,
    current_page: 0,
    status,
    rating: null,
    review: null,
    started_at: status === "reading" ? toDateKey() : null,
    finished_at: null,
  });
}

export async function saveBook(id: string, patch: Partial<NewRow<Book>>) {
  return update("books", id, patch);
}

const statusQueue = new Map<string, Promise<unknown>>();

/** Change status; finishing a book grants its XP once, un-finishing takes it back. Changes to one book run in order. */
export function setBookStatus(book: Book, status: BookStatus): Promise<number> {
  const prev = statusQueue.get(book.id) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(async () => applyStatus((await getDB().books.get(book.id)) ?? book, status));
  statusQueue.set(book.id, next);
  void next.finally(() => statusQueue.get(book.id) === next && statusQueue.delete(book.id));
  return next;
}

async function applyStatus(book: Book, status: BookStatus): Promise<number> {
  if (book.status === status) return 0;
  const today = toDateKey();
  const patch: Partial<Book> = { status };
  if (status === "reading" && !book.started_at) patch.started_at = today;
  if (status === "read") {
    patch.finished_at = book.finished_at ?? today;
    if (book.total_pages) patch.current_page = book.total_pages;
  } else patch.finished_at = null;
  await update("books", book.id, patch);
  const rules = await getXpRules();
  if (status === "read")
    return awardXp({ type: "book_finished", sourceId: book.id, date: today, keyDate: "once", xp: rules.book_finished.xp, dailyCap: null, meta: { title: book.title } });
  return book.status === "read" ? 0 - (await revokeXp("book_finished", book.id, "once")) : 0;
}

export async function deleteBook(id: string) {
  const db = getDB();
  for (const s of await db.reading_sessions.where("book_id").equals(id).toArray()) if (!s.deleted_at) await deleteSession(s.id);
  return remove("books", id);
}

/**
 * Log a reading session: pages from the current page to `toPage`, plus minutes.
 * Minutes also count as reading time (time log + focus XP); reaching the last page finishes the book.
 */
export async function logReading(book: Book, toPage: number, minutes: number, date = toDateKey()) {
  const pages = pagesBetween(book.current_page, toPage, book.total_pages);
  if (pages == null) throw new Error("invalidPage");
  const mins = Math.max(0, Math.min(1440, Math.round(minutes || 0)));
  const session = await insert("reading_sessions", {
    book_id: book.id,
    session_date: date,
    start_page: book.current_page,
    end_page: toPage,
    pages,
    minutes: mins,
  });
  let gained = 0;
  if (mins > 0) {
    const log = await insert("time_logs", {
      activity: "reading",
      category_id: null,
      log_date: date,
      minutes: mins,
      note: book.title,
      source_type: "reading_session",
      source_id: session.id,
    });
    const rules = await getXpRules();
    const xp = focusXp(mins, rules.focus_minutes.xp);
    if (xp > 0) gained += await awardXp({ type: "focus_minutes", sourceId: log.id, date, xp, dailyCap: rules.focus_minutes.dailyCap });
  }
  const patch: Partial<Book> = { current_page: Math.max(book.current_page, toPage) };
  if (book.status === "want") {
    patch.status = "reading";
    patch.started_at = book.started_at ?? date;
  }
  await update("books", book.id, patch);
  const finished = book.total_pages != null && toPage >= book.total_pages && book.status !== "read";
  if (finished) gained += await setBookStatus({ ...book, ...patch } as Book, "read");
  return { session, gained, finished };
}

export async function deleteSession(id: string) {
  const db = getDB();
  const logs = await db.time_logs.filter((x) => x.source_type === "reading_session" && x.source_id === id && !x.deleted_at).toArray();
  for (const l of logs) {
    await remove("time_logs", l.id);
    await revokeXp("focus_minutes", l.id, l.log_date);
  }
  return remove("reading_sessions", id);
}

export async function addQuote(bookId: string, text: string, page: number | null, note: string | null) {
  if (!text.trim()) throw new Error("text");
  return insert("book_quotes", { book_id: bookId, text: text.trim(), page, note });
}
export const deleteQuote = (id: string) => remove("book_quotes", id);

export async function saveChapterNote(id: string | null, bookId: string, chapter: string, content: string) {
  if (id) return update("book_notes", id, { chapter, content_md: content });
  return insert("book_notes", { book_id: bookId, chapter: chapter.trim(), content_md: content });
}
export const deleteChapterNote = (id: string) => remove("book_notes", id);
