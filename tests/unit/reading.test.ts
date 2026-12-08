import { describe, expect, it, vi } from "vitest";
import { isValidIsbn, pagesBetween, progressPct, readingStats } from "@/features/reading/lib/reading-logic";
import { parseSearch, searchBooks } from "@/features/reading/lib/openlibrary";

describe("reading logic", () => {
  it("validates ISBN-10 and ISBN-13 checksums", () => {
    expect(isValidIsbn("978-0-13-235088-4")).toBe(true);
    expect(isValidIsbn("0132350882")).toBe(true);
    expect(isValidIsbn("080442957X")).toBe(true);
    expect(isValidIsbn("9780132350885")).toBe(false);
    expect(isValidIsbn("clean code")).toBe(false);
  });
  it("computes progress and pages", () => {
    expect(progressPct({ current_page: 50, total_pages: 200, status: "reading" })).toBe(0.25);
    expect(progressPct({ current_page: 0, total_pages: null, status: "read" })).toBe(1);
    expect(pagesBetween(50, 80, 200)).toBe(30);
    expect(pagesBetween(50, 250, 200)).toBeNull();
    expect(pagesBetween(50, 40, 200)).toBe(0);
  });
  it("aggregates stats in a date range", () => {
    const b = (status: "read" | "reading" | "want", finished_at: string | null) => ({ status, finished_at, deleted_at: null }) as never;
    const s = (d: string, pages: number, minutes: number) => ({ session_date: d, pages, minutes, deleted_at: null }) as never;
    const st = readingStats([b("read", "2026-03-01"), b("read", "2025-12-01"), b("reading", null), b("want", null)], [s("2026-01-02", 30, 40), s("2025-12-30", 10, 15)], "2026-01-01", "2026-12-31");
    expect(st).toEqual({ booksFinished: 1, pages: 30, minutes: 40, reading: 1, want: 1 });
  });
});

describe("Open Library", () => {
  it("parses search docs", () => {
    const r = parseSearch({ docs: [{ key: "/works/OL1W", title: "Clean Code", author_name: ["Robert C. Martin"], isbn: ["0132350882", "9780132350884"], cover_i: 123, number_of_pages_median: 431 }] });
    expect(r[0]).toMatchObject({ title: "Clean Code", authors: "Robert C. Martin", isbn: "9780132350884", total_pages: 431, cover_url: "https://covers.openlibrary.org/b/id/123-M.jpg" });
  });
  it("uses an ISBN query when given a valid ISBN", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ docs: [{ title: "Clean Code" }] }), { status: 200 }));
    const r = await searchBooks("978-0132350884", f as unknown as typeof fetch);
    expect((f.mock.calls[0] as unknown as [string])[0]).toContain("isbn=9780132350884");
    expect(r[0].isbn).toBe("9780132350884");
  });
  it("throws on HTTP errors", async () => {
    const f = vi.fn(async () => new Response("", { status: 503 }));
    await expect(searchBooks("x", f as unknown as typeof fetch)).rejects.toThrow("503");
  });
});
