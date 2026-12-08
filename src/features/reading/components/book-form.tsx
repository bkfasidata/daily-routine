"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, Search, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { useT } from "@/lib/i18n";
import type { Book, BookStatus } from "@/lib/types";
import { addAttachment } from "@/features/notes/lib/notes-service";
import { searchBooks, type BookCandidate } from "../lib/openlibrary";
import { isValidIsbn, normalizeIsbn } from "../lib/reading-logic";
import { addBook, saveBook } from "../lib/reading-service";
import { ATTACHMENT_PREFIX, BookCover } from "./book-cover";

/** Search Open Library by title or ISBN; picking a result pre-fills the form. */
function BookSearch({ onPick }: { onPick: (c: BookCandidate) => void }) {
  const t = useT();
  const [q, setQ] = useState("");
  const [state, setState] = useState<{ loading: boolean; items: BookCandidate[] | null; error: boolean }>({ loading: false, items: null, error: false });
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => () => ctl.current?.abort(), []);

  async function run() {
    if (q.trim().length < 2) return;
    ctl.current?.abort();
    ctl.current = new AbortController();
    setState({ loading: true, items: null, error: false });
    try {
      const items = await searchBooks(q, fetch, ctl.current.signal);
      setState({ loading: false, items, error: false });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setState({ loading: false, items: null, error: true });
    }
  }

  return (
    <div className="space-y-2">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("reading.search")} aria-label={t("reading.search")} autoFocus />
        <Button type="submit" variant="secondary" disabled={state.loading} aria-label={t("reading.search")}>
          {state.loading ? <Loader2 className="animate-spin" /> : <Search />}
        </Button>
      </form>
      {state.loading && <p className="text-xs text-muted-foreground">{t("reading.searching")}</p>}
      {state.error && <p role="alert" className="text-xs text-red-500">{t("reading.lookupFailed")}</p>}
      {state.items && state.items.length === 0 && <p className="text-xs text-muted-foreground">{t("reading.noResults")}</p>}
      {state.items && state.items.length > 0 && (
        <ul className="max-h-72 space-y-1 overflow-y-auto">
          {state.items.map((c, i) => (
            <li key={`${c.ol_key}-${i}`}>
              <button type="button" onClick={() => onPick(c)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-muted">
                <BookCover book={{ title: c.title, cover_url: c.cover_url }} className="w-10 shrink-0 rounded-md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{c.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[c.authors, c.year, c.total_pages && `${c.total_pages} tr.`].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[11px] text-muted-foreground">{t("reading.from")}</p>
    </div>
  );
}

export function BookForm({ book, onDone }: { book?: Book; onDone: (id?: string) => void }) {
  const t = useT();
  const [title, setTitle] = useState(book?.title ?? "");
  const [authors, setAuthors] = useState(book?.authors ?? "");
  const [isbn, setIsbn] = useState(book?.isbn ?? "");
  const [pages, setPages] = useState(book?.total_pages ? String(book.total_pages) : "");
  const [cover, setCover] = useState(book?.cover_url ?? "");
  const [olKey, setOlKey] = useState<string | null>(book?.ol_key ?? null);
  const [status, setStatus] = useState<BookStatus>(book?.status ?? "want");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function pick(c: BookCandidate) {
    setTitle(c.title);
    setAuthors(c.authors ?? "");
    setIsbn(c.isbn ?? "");
    setPages(c.total_pages ? String(c.total_pages) : "");
    setCover(c.cover_url ?? "");
    setOlKey(c.ol_key);
  }

  return (
    <div className="space-y-4">
      {!book && <BookSearch onPick={pick} />}
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim()) return setError(t("reading.bookTitle"));
          const n = isbn.trim() ? normalizeIsbn(isbn) : null;
          if (n && !isValidIsbn(n)) return setError(`${t("reading.isbn")} ✗`);
          const total = pages ? Number(pages) : null;
          if (total != null && (!Number.isFinite(total) || total < 1 || total > 20000)) return setError(t("reading.invalidPage"));
          const data = { title, authors: authors || null, isbn: n, total_pages: total, cover_url: cover.trim() || null, ol_key: olKey };
          if (book) {
            await saveBook(book.id, { ...data, title: title.trim(), current_page: total ? Math.min(book.current_page, total) : book.current_page });
            toast.success(t("common.saved"));
            onDone(book.id);
          } else {
            const row = await addBook({ ...data, status });
            toast.success(t("common.saved"));
            onDone(row.id);
          }
        }}
      >
        {!book && <p className="text-xs font-medium text-muted-foreground">{t("reading.manual")}</p>}
        <div className="flex gap-3">
          <BookCover book={{ title: title || "?", cover_url: cover || null }} className="w-20 shrink-0" />
          <div className="flex-1 space-y-3">
            <Field label={t("reading.bookTitle")}>
              <Input value={title} onChange={(e) => (setTitle(e.target.value), setError(null))} maxLength={300} />
            </Field>
            <Field label={t("reading.authors")}>
              <Input value={authors} onChange={(e) => setAuthors(e.target.value)} maxLength={300} />
            </Field>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("reading.isbn")}>
            <Input value={isbn} onChange={(e) => (setIsbn(e.target.value), setError(null))} inputMode="numeric" maxLength={20} />
          </Field>
          <Field label={t("reading.pages")}>
            <Input value={pages} onChange={(e) => (setPages(e.target.value.replace(/\D/g, "")), setError(null))} inputMode="numeric" />
          </Field>
        </div>
        <div className="flex items-end gap-2">
          <Field label={t("reading.coverUrl")} className="flex-1">
            <Input value={cover.startsWith(ATTACHMENT_PREFIX) ? "" : cover} placeholder="https://…" onChange={(e) => setCover(e.target.value)} type="url" />
          </Field>
          <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
            <Upload /> {t("reading.coverUpload")}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                const a = await addAttachment(null, f, f.name);
                setCover(`${ATTACHMENT_PREFIX}${a.id}`);
              } catch {
                toast.error(t("notes.tooLarge"));
              }
            }}
          />
        </div>
        {!book && (
          <Field label={t("reading.status")}>
            <Select value={status} onChange={(e) => setStatus(e.target.value as BookStatus)}>
              <option value="want">{t("reading.want")}</option>
              <option value="reading">{t("reading.reading")}</option>
            </Select>
          </Field>
        )}
        {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onDone()}>
            {t("common.cancel")}
          </Button>
          <Button type="submit">{t("common.save")}</Button>
        </div>
      </form>
    </div>
  );
}
