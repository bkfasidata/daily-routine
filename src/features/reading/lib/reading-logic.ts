import type { Book, ReadingSession } from "@/lib/types";

export function normalizeIsbn(raw: string): string {
  return raw.replace(/[^0-9Xx]/g, "").toUpperCase();
}

/** Valid ISBN-10 or ISBN-13 (checksum included). */
export function isValidIsbn(raw: string): boolean {
  const s = normalizeIsbn(raw);
  if (s.length === 10) {
    if (!/^\d{9}[\dX]$/.test(s)) return false;
    const sum = s.split("").reduce((acc, ch, i) => acc + (ch === "X" ? 10 : Number(ch)) * (10 - i), 0);
    return sum % 11 === 0;
  }
  if (s.length === 13) {
    if (!/^\d{13}$/.test(s)) return false;
    const sum = s.split("").reduce((acc, ch, i) => acc + Number(ch) * (i % 2 === 0 ? 1 : 3), 0);
    return sum % 10 === 0;
  }
  return false;
}

export function progressPct(b: Pick<Book, "current_page" | "total_pages" | "status">): number {
  if (b.status === "read") return 1;
  if (!b.total_pages) return 0;
  return Math.max(0, Math.min(1, b.current_page / b.total_pages));
}

/** Pages read when moving from `from` to `to`, clamped to the book. Returns null when the page is invalid. */
export function pagesBetween(from: number, to: number, total: number | null): number | null {
  if (!Number.isFinite(to) || to < 0) return null;
  if (total != null && to > total) return null;
  return Math.max(0, to - from);
}

export interface ReadingStats {
  booksFinished: number;
  pages: number;
  minutes: number;
  reading: number;
  want: number;
}

export function readingStats(books: Book[], sessions: ReadingSession[], from = "0000-01-01", to = "9999-12-31"): ReadingStats {
  const live = books.filter((b) => !b.deleted_at);
  const s = sessions.filter((x) => !x.deleted_at && x.session_date >= from && x.session_date <= to);
  return {
    booksFinished: live.filter((b) => b.status === "read" && b.finished_at && b.finished_at >= from && b.finished_at <= to).length,
    pages: s.reduce((a, x) => a + x.pages, 0),
    minutes: s.reduce((a, x) => a + x.minutes, 0),
    reading: live.filter((b) => b.status === "reading").length,
    want: live.filter((b) => b.status === "want").length,
  };
}

/** Pages per day for the last N days (for a small chart). */
export function pagesByDay(sessions: ReadingSession[], days: string[]) {
  const m = new Map(days.map((d) => [d, 0]));
  for (const s of sessions) if (!s.deleted_at && m.has(s.session_date)) m.set(s.session_date, m.get(s.session_date)! + s.pages);
  return days.map((d) => ({ date: d, pages: m.get(d)! }));
}
