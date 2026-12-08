"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Pencil, Plus, Quote, Sparkles, Star, StickyNote, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BentoCard } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { ProgressRing } from "@/components/ui/progress-ring";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useRows } from "@/lib/hooks/use-data";
import { useDateLocale, useT, type MessageKey } from "@/lib/i18n";
import { toDateKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Book, BookNote, BookStatus, Note } from "@/lib/types";
import { notifyXp } from "@/components/app/xp-toast";
import { callAi } from "@/features/ai/client";
import { aiErrorKey } from "@/features/notes/components/ai-panel";
import { Markdown } from "@/features/notes/components/markdown";
import { NoteForm } from "@/features/notes/components/note-form";
import { createNote, linkNote } from "@/features/notes/lib/notes-service";
import { progressPct } from "../lib/reading-logic";
import { addQuote, deleteBook, deleteChapterNote, deleteQuote, deleteSession, logReading, saveBook, saveChapterNote, setBookStatus } from "../lib/reading-service";
import { BookCover } from "./book-cover";
import { BookForm } from "./book-form";

function DelButton({ onConfirm, label }: { onConfirm: () => Promise<unknown>; label: string }) {
  const [c, setC] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      onBlur={() => setC(false)}
      onClick={async () => (c ? await onConfirm() : setC(true))}
      className={cn("shrink-0 rounded-lg text-xs", c ? "px-2 py-1 text-red-500" : "p-1.5 text-muted-foreground hover:bg-muted")}
    >
      {c ? "✓ " + label : <Trash2 className="size-4" />}
    </button>
  );
}

function LogSession({ book }: { book: Book }) {
  const t = useT();
  const [toPage, setToPage] = useState("");
  const [minutes, setMinutes] = useState("");
  const [date, setDate] = useState(toDateKey());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        const p = Number(toPage);
        if (!toPage || !Number.isFinite(p) || p < book.current_page || (book.total_pages != null && p > book.total_pages)) return setError(t("reading.invalidPage"));
        setBusy(true);
        try {
          const r = await logReading(book, p, Number(minutes) || 0, date);
          notifyXp(r.gained);
          if (r.finished) toast.success(`🎉 ${t("reading.finished")}`);
          else toast.success(t("common.saved"));
          setToPage("");
          setMinutes("");
          setError(null);
        } catch {
          setError(t("reading.invalidPage"));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label={t("reading.toPage")}>
        <Input
          inputMode="numeric"
          value={toPage}
          placeholder={`${book.current_page}${book.total_pages ? `–${book.total_pages}` : "+"}`}
          onChange={(e) => (setToPage(e.target.value.replace(/\D/g, "")), setError(null))}
        />
      </Field>
      <Field label={t("reading.minutes")}>
        <Input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, "").slice(0, 4))} />
      </Field>
      <Field label={t("reading.date")} className="col-span-2 sm:col-span-1">
        <Input type="date" value={date} max={toDateKey()} onChange={(e) => setDate(e.target.value || toDateKey())} />
      </Field>
      <Button type="submit" disabled={busy} className="col-span-2 sm:col-span-1">
        {t("reading.logSession")}
      </Button>
      {error && <p role="alert" className="col-span-full text-xs text-red-500">{error}</p>}
    </form>
  );
}

function Stars({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const t = useT();
  return (
    <div className="flex gap-0.5" role="radiogroup" aria-label={t("reading.rating")}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n}`} onClick={() => onChange(value === n ? null : n)}>
          <Star className={cn("size-6", value && n <= value ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40")} />
        </button>
      ))}
    </div>
  );
}

function ReviewBox({ book }: { book: Book }) {
  const t = useT();
  const [text, setText] = useState(book.review ?? "");
  return (
    <div className="space-y-2">
      <Stars value={book.rating} onChange={(v) => void saveBook(book.id, { rating: v })} />
      <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t("reading.writeReview")} aria-label={t("reading.review")} className="min-h-28" />
      <Button size="sm" disabled={text === (book.review ?? "")} onClick={async () => (await saveBook(book.id, { review: text.trim() || null }), toast.success(t("common.saved")))}>
        {t("common.save")}
      </Button>
    </div>
  );
}

function QuoteForm({ bookId }: { bookId: string }) {
  const t = useT();
  const [text, setText] = useState("");
  const [page, setPage] = useState("");
  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        await addQuote(bookId, text, page ? Number(page) : null, null);
        setText("");
        setPage("");
      }}
    >
      <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t("reading.quoteText")} aria-label={t("reading.quoteText")} className="min-h-16" />
      <div className="flex gap-2">
        <Input value={page} onChange={(e) => setPage(e.target.value.replace(/\D/g, ""))} placeholder={t("reading.page")} aria-label={t("reading.page")} inputMode="numeric" className="w-24" />
        <Button type="submit" size="default" variant="secondary" disabled={!text.trim()}>
          <Plus /> {t("reading.addQuote")}
        </Button>
      </div>
    </form>
  );
}

function ChapterNoteForm({ bookId, note, onDone }: { bookId: string; note?: BookNote; onDone: () => void }) {
  const t = useT();
  const [chapter, setChapter] = useState(note?.chapter ?? "");
  const [content, setContent] = useState(note?.content_md ?? "");
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!chapter.trim() && !content.trim()) return;
        await saveChapterNote(note?.id ?? null, bookId, chapter.trim() || "—", content);
        onDone();
      }}
    >
      <Field label={t("reading.chapter")}>
        <Input value={chapter} onChange={(e) => setChapter(e.target.value)} maxLength={120} autoFocus />
      </Field>
      <Field label={t("reading.note")}>
        <Textarea value={content} onChange={(e) => setContent(e.target.value)} className="min-h-40 font-mono text-[13px]" placeholder={t("notes.placeholderBody")} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit">{t("common.save")}</Button>
      </div>
    </form>
  );
}

function QuizBox({ text }: { text: string }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [qs, setQs] = useState<{ q: string; a: string }[] | null>(null);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [error, setError] = useState<MessageKey | null>(null);
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{t("reading.quizHint")}</p>
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={async () => {
          if (!text.trim()) return setError("ai.empty");
          setBusy(true);
          setError(null);
          try {
            const r = await callAi({ task: "quiz", text });
            if (r.task === "quiz") {
              setQs(r.questions);
              setShown(new Set());
            }
          } catch (e) {
            setError(aiErrorKey(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} {t("ai.quiz")}
      </Button>
      {error && <p role="alert" className="text-xs text-red-500">{t(error)}</p>}
      {qs && (
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          {qs.map((x, i) => (
            <li key={i}>
              <p className="font-medium">{x.q}</p>
              {shown.has(i) ? (
                <p className="text-muted-foreground">{x.a}</p>
              ) : (
                <button className="text-xs text-primary" onClick={() => setShown(new Set([...shown, i]))}>
                  {t("ai.showAnswer")}
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function BookDetail({ id }: { id: string }) {
  const t = useT();
  const loc = useDateLocale();
  const router = useRouter();
  const books = useRows("books");
  const allSessions = useRows("reading_sessions");
  const allQuotes = useRows("book_quotes");
  const allChapters = useRows("book_notes");
  const links = useRows("note_links");
  const notes = useRows("notes");
  const [edit, setEdit] = useState(false);
  const [chapterDlg, setChapterDlg] = useState<BookNote | "new" | null>(null);
  const [noteDlg, setNoteDlg] = useState<Note | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  const book = books?.find((b) => b.id === id);
  const sessions = useMemo(() => (allSessions ?? []).filter((s) => s.book_id === id).sort((a, b) => b.session_date.localeCompare(a.session_date) || b.created_at.localeCompare(a.created_at)), [allSessions, id]);
  const quotes = useMemo(() => (allQuotes ?? []).filter((q) => q.book_id === id).sort((a, b) => (a.page ?? 0) - (b.page ?? 0)), [allQuotes, id]);
  const chapters = useMemo(() => (allChapters ?? []).filter((c) => c.book_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at)), [allChapters, id]);
  const linkedNotes = useMemo(() => {
    const ids = new Set((links ?? []).filter((l) => l.target_type === "book" && l.target_id === id).map((l) => l.note_id));
    return (notes ?? []).filter((n) => ids.has(n.id));
  }, [links, notes, id]);

  if (!books || !allSessions) return <Skeleton className="h-96 rounded-3xl" />;
  if (!book)
    return (
      <EmptyState
        text="404"
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/reading">{t("nav.reading")}</Link>
          </Button>
        }
      />
    );

  const pct = Math.round(progressPct(book) * 100);
  const minutes = sessions.reduce((a, s) => a + s.minutes, 0);
  const quizText = [
    `${book.title}${book.authors ? ` — ${book.authors}` : ""}`,
    ...chapters.map((c) => `## ${c.chapter}\n${c.content_md}`),
    ...quotes.map((q) => `> ${q.text}`),
  ].join("\n\n");

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="sm">
        <Link href="/reading">
          <ArrowLeft /> {t("reading.library")}
        </Link>
      </Button>

      <div className="grid gap-4 lg:grid-cols-3">
        <BentoCard className="lg:col-span-2">
          <div className="flex gap-4">
            <BookCover book={book} className="w-28 shrink-0 sm:w-36" />
            <div className="min-w-0 flex-1 space-y-2">
              <h1 className="text-xl font-bold leading-tight sm:text-2xl">{book.title}</h1>
              {book.authors && <p className="text-sm text-muted-foreground">{book.authors}</p>}
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {book.isbn && <span>ISBN {book.isbn}</span>}
                {book.total_pages && <span>{book.total_pages} {t("reading.pages").toLowerCase()}</span>}
                {book.started_at && <span>{t("reading.startedAt")}: {format(new Date(`${book.started_at}T00:00`), "d MMM yyyy", { locale: loc })}</span>}
                {book.finished_at && <span>{t("reading.finishedAt")}: {format(new Date(`${book.finished_at}T00:00`), "d MMM yyyy", { locale: loc })}</span>}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Select
                  key={book.status /* uncontrolled: keeps the user's pick until the saved status arrives */}
                  aria-label={t("reading.status")}
                  className="w-40"
                  defaultValue={book.status}
                  onChange={async (e) => {
                    const d = await setBookStatus(book, e.target.value as BookStatus);
                    notifyXp(d);
                    if (e.target.value === "read") toast.success(`🎉 ${t("reading.finished")}`);
                  }}
                >
                  <option value="want">{t("reading.want")}</option>
                  <option value="reading">{t("reading.reading")}</option>
                  <option value="read">{t("reading.read")}</option>
                </Select>
                <Button variant="outline" size="icon" aria-label={t("reading.editBook")} onClick={() => setEdit(true)}>
                  <Pencil />
                </Button>
                <Button
                  variant={confirmDel ? "destructive" : "outline"}
                  size={confirmDel ? "default" : "icon"}
                  aria-label={t("reading.deleteBook")}
                  onBlur={() => setConfirmDel(false)}
                  onClick={async () => {
                    if (!confirmDel) return setConfirmDel(true);
                    await deleteBook(book.id);
                    toast(t("common.deleted"));
                    router.push("/reading");
                  }}
                >
                  {confirmDel ? t("common.confirmDelete") : <Trash2 />}
                </Button>
              </div>
            </div>
          </div>
        </BentoCard>
        <BentoCard className="flex items-center justify-center" delay={0.05}>
          <div className="flex items-center gap-5">
            <ProgressRing value={pct / 100} size={120} color={book.status === "read" ? "#10b981" : "#f59e0b"} label={t("reading.progress")}>
              <span className="text-2xl font-bold tabular-nums">{pct}%</span>
            </ProgressRing>
            <div className="space-y-1 text-sm">
              <p>
                <b className="tabular-nums">{book.current_page}</b>
                {book.total_pages ? ` / ${book.total_pages}` : ""} <span className="text-muted-foreground">{t("reading.pages").toLowerCase()}</span>
              </p>
              <p>
                <b className="tabular-nums">{(minutes / 60).toFixed(1)}</b> <span className="text-muted-foreground">{t("reading.hoursRead").toLowerCase()}</span>
              </p>
              <p>
                <b className="tabular-nums">{sessions.length}</b> <span className="text-muted-foreground">{t("reading.sessions").toLowerCase()}</span>
              </p>
            </div>
          </div>
        </BentoCard>
      </div>

      {book.status !== "read" && (
        <BentoCard title={t("reading.logSession")} delay={0.08}>
          <LogSession book={book} />
        </BentoCard>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <BentoCard title={t("reading.sessions")} delay={0.1}>
          {sessions.length === 0 ? (
            <EmptyState text={t("reading.noSessions")} />
          ) : (
            <ul className="max-h-72 divide-y divide-border overflow-y-auto">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="w-24 text-xs text-muted-foreground">{format(new Date(`${s.session_date}T00:00`), "d MMM yyyy", { locale: loc })}</span>
                  <span className="flex-1">
                    {s.start_page} → {s.end_page} <span className="text-muted-foreground">(+{s.pages})</span>
                  </span>
                  {s.minutes > 0 && <span className="text-xs text-muted-foreground">{s.minutes} {t("common.min")}</span>}
                  <DelButton label={t("common.delete")} onConfirm={() => deleteSession(s.id)} />
                </li>
              ))}
            </ul>
          )}
        </BentoCard>

        <BentoCard title={t("reading.quotes")} icon={<Quote />} delay={0.12}>
          <div className="space-y-3">
            {quotes.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("reading.noQuotes")}</p>
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto">
                {quotes.map((q) => (
                  <li key={q.id} className="flex gap-2 rounded-xl border-l-4 border-amber-400 bg-muted/40 p-3 text-sm">
                    <p className="flex-1 italic">
                      “{q.text}”{q.page != null && <span className="not-italic text-xs text-muted-foreground"> — {t("reading.page")} {q.page}</span>}
                    </p>
                    <DelButton label={t("common.delete")} onConfirm={() => deleteQuote(q.id)} />
                  </li>
                ))}
              </ul>
            )}
            <QuoteForm bookId={book.id} />
          </div>
        </BentoCard>

        <BentoCard
          title={t("reading.chapterNotes")}
          delay={0.14}
          action={
            <button className="text-xs text-primary" onClick={() => setChapterDlg("new")}>
              + {t("reading.addChapterNote")}
            </button>
          }
        >
          {chapters.length === 0 ? (
            <EmptyState text={t("reading.noChapterNotes")} action={<Button size="sm" variant="outline" onClick={() => setChapterDlg("new")}><Plus /> {t("reading.addChapterNote")}</Button>} />
          ) : (
            <ul className="space-y-2">
              {chapters.map((c) => (
                <li key={c.id} className="rounded-xl border border-border p-3">
                  <div className="flex items-center gap-2">
                    <h4 className="flex-1 text-sm font-semibold">{c.chapter}</h4>
                    <button className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted" aria-label={t("common.edit")} onClick={() => setChapterDlg(c)}>
                      <Pencil className="size-4" />
                    </button>
                    <DelButton label={t("common.delete")} onConfirm={() => deleteChapterNote(c.id)} />
                  </div>
                  <Markdown text={c.content_md} className="mt-1 text-muted-foreground" />
                </li>
              ))}
            </ul>
          )}
        </BentoCard>

        <div className="space-y-4">
          <BentoCard title={t("reading.review")} icon={<Star />} delay={0.16}>
            <ReviewBox key={book.id} book={book} />
          </BentoCard>
          <BentoCard title={t("ai.quiz")} icon={<Sparkles />} delay={0.18}>
            <QuizBox text={quizText} />
          </BentoCard>
          <BentoCard
            title={t("notes.linkedNotes")}
            icon={<StickyNote />}
            delay={0.2}
            action={
              <button
                className="text-xs text-primary"
                onClick={async () => {
                  const n = await createNote({ title: `📖 ${book.title}`, content_md: "" });
                  await linkNote(n.id, "book", book.id);
                  setNoteDlg(n);
                }}
              >
                + {t("notes.new")}
              </button>
            }
          >
            {linkedNotes.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("notes.none")}</p>
            ) : (
              <ul className="space-y-1">
                {linkedNotes.map((n) => (
                  <li key={n.id}>
                    <button className="w-full truncate rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted" onClick={() => setNoteDlg(n)}>
                      {n.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </BentoCard>
        </div>
      </div>

      <Dialog open={edit} onOpenChange={setEdit} title={t("reading.editBook")} className="sm:max-w-xl">
        {edit && <BookForm book={book} onDone={() => setEdit(false)} />}
      </Dialog>
      <Dialog open={chapterDlg !== null} onOpenChange={(o) => !o && setChapterDlg(null)} title={t("reading.chapterNotes")}>
        {chapterDlg && <ChapterNoteForm bookId={book.id} note={chapterDlg === "new" ? undefined : chapterDlg} onDone={() => setChapterDlg(null)} />}
      </Dialog>
      <Dialog open={noteDlg !== null} onOpenChange={(o) => !o && setNoteDlg(null)} title={t("common.edit")} className="sm:max-w-3xl">
        {noteDlg && <NoteForm key={noteDlg.id} note={noteDlg} onDone={() => setNoteDlg(null)} />}
      </Dialog>
    </div>
  );
}
