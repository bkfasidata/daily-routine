"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { BookOpen, ListChecks, ListTodo, Mic, MicOff, Pin, PinOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useRows } from "@/lib/hooks/use-data";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Note } from "@/lib/types";
import { addFolder, createNote, deleteNoteDeep, linkNote, normalizeTag, toggleChecklistItem, unlinkNote, updateNote } from "../lib/notes-service";
import { Markdown } from "./markdown";
import { AttachmentsPanel } from "./attachments";
import { AiPanel } from "./ai-panel";
import { useDictation } from "./use-dictation";

export { Markdown };

export function TagInput({ value, onChange, suggestions }: { value: string[]; onChange: (v: string[]) => void; suggestions: string[] }) {
  const t = useT();
  const [draft, setDraft] = useState("");
  const add = (raw: string) => {
    const tag = normalizeTag(raw);
    if (tag && !value.includes(tag)) onChange([...value, tag]);
    setDraft("");
  };
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-1 rounded-xl border border-border px-2 py-1.5">
      {value.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
          #{tag}
          <button type="button" aria-label={`${t("common.delete")} ${tag}`} onClick={() => onChange(value.filter((x) => x !== tag))}>
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        value={draft}
        list="tag-suggestions"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add(draft);
          } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => draft && add(draft)}
        placeholder={t("notes.addTag")}
        aria-label={t("notes.tags")}
        className="min-w-32 flex-1 bg-transparent text-sm outline-none"
      />
      <datalist id="tag-suggestions">
        {suggestions.filter((s) => !value.includes(s)).map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}

function LinksPanel({ noteId, ensureNote }: { noteId: string | null; ensureNote: () => Promise<string | null> }) {
  const t = useT();
  const links = useRows("note_links");
  const tasks = useRows("tasks");
  const books = useRows("books");
  const mine = (links ?? []).filter((l) => l.note_id === noteId);
  const label = (type: string, id: string) =>
    type === "task" ? tasks?.find((x) => x.id === id)?.title : type === "book" ? books?.find((x) => x.id === id)?.title : undefined;
  const linked = new Set(mine.map((l) => l.target_id));
  async function link(type: "task" | "book", id: string) {
    if (!id) return;
    const nid = await ensureNote();
    if (nid) await linkNote(nid, type, id);
  }
  return (
    <div className="space-y-2">
      <span className="text-xs font-medium text-muted-foreground">{t("notes.links")}</span>
      {mine.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {mine.map((l) => (
            <span key={l.id} className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs">
              {l.target_type === "book" ? <BookOpen className="size-3.5" /> : <ListTodo className="size-3.5" />}
              {l.target_type === "book" ? (
                <Link href={`/reading/book?id=${l.target_id}`} className="hover:underline">
                  {label(l.target_type, l.target_id) ?? "—"}
                </Link>
              ) : (
                <span>{label(l.target_type, l.target_id) ?? "—"}</span>
              )}
              <button type="button" aria-label={t("common.delete")} onClick={() => unlinkNote(l.id)}>
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <Select aria-label={t("notes.linkTask")} value="" onChange={(e) => link("task", e.target.value)}>
          <option value="">+ {t("notes.linkTask")}</option>
          {(tasks ?? [])
            .filter((x) => !linked.has(x.id))
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .slice(0, 200)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
        </Select>
        <Select aria-label={t("notes.linkBook")} value="" onChange={(e) => link("book", e.target.value)}>
          <option value="">+ {t("notes.linkBook")}</option>
          {(books ?? [])
            .filter((x) => !linked.has(x.id))
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
        </Select>
      </div>
    </div>
  );
}

export function NoteForm({ note, quick, defaultFolder, onDone }: { note?: Note; quick?: boolean; defaultFolder?: string | null; onDone: () => void }) {
  const t = useT();
  const [noteId, setNoteId] = useState<string | null>(note?.id ?? null);
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.content_md ?? "");
  const [pinned, setPinned] = useState(note?.is_pinned ?? false);
  const [folderId, setFolderId] = useState<string | null>(note?.folder_id ?? defaultFolder ?? null);
  const [tags, setTags] = useState<string[]>(note?.tags ?? []);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [error, setError] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const folders = useRows("note_folders");
  const allNotes = useRows("notes");
  const attachments = useRows("attachments");
  const myFiles = useMemo(() => (attachments ?? []).filter((a) => noteId && a.note_id === noteId), [attachments, noteId]);
  const allTags = useMemo(() => [...new Set((allNotes ?? []).flatMap((n) => n.tags ?? []))].sort(), [allNotes]);

  const dict = useDictation((text) => setBody((b) => (b && !/\s$/.test(b) ? `${b} ${text}` : b + text)));

  function fields() {
    const fallbackTitle = title.trim() || body.trim().split("\n")[0].replace(/^[#>*\-\s[\]x]+/i, "").slice(0, 80) || t("notes.quick");
    return { title: fallbackTitle, content_md: body, is_pinned: pinned, folder_id: folderId, tags };
  }

  /** New notes are saved first when the user attaches a file or adds a link. */
  async function ensureNote(): Promise<string | null> {
    if (noteId) return noteId;
    if (!title.trim() && !body.trim()) {
      setError(t("notes.required"));
      return null;
    }
    const row = await createNote({ ...fields(), is_quick: Boolean(quick) });
    setNoteId(row.id);
    toast(t("notes.saveFirst"));
    return row.id;
  }

  function insertAtCursor(snippet: string) {
    const el = area.current;
    if (!el || tab !== "write") return setBody((b) => b + snippet);
    const { selectionStart: s, selectionEnd: e } = el;
    const next = body.slice(0, s) + snippet + body.slice(e);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = s + snippet.length;
    });
  }

  async function applyClassify(newTags: string[], folderName: string | null) {
    setTags((cur) => [...new Set([...cur, ...newTags.map(normalizeTag).filter(Boolean)])]);
    if (!folderName) return;
    const hit = folders?.find((f) => f.name.toLowerCase() === folderName.toLowerCase());
    setFolderId(hit ? hit.id : (await addFolder(folderName)).id);
  }

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim() && !body.trim()) return setError(t("notes.required"));
        dict.stop();
        if (noteId) await updateNote(noteId, fields());
        else await createNote({ ...fields(), is_quick: Boolean(quick) });
        toast.success(t("common.saved"));
        onDone();
      }}
    >
      <div className="flex gap-2">
        <Input value={title} onChange={(e) => (setTitle(e.target.value), setError(null))} placeholder={t("notes.placeholderTitle")} aria-label={t("notes.placeholderTitle")} maxLength={200} autoFocus={!quick} />
        <Button type="button" variant={pinned ? "default" : "outline"} size="icon" onClick={() => setPinned(!pinned)} aria-label={pinned ? t("notes.unpin") : t("notes.pin")}>
          {pinned ? <PinOff /> : <Pin />}
        </Button>
      </div>
      {!quick && (
        <div className="grid gap-2 sm:grid-cols-[180px_1fr]">
          <Select aria-label={t("notes.folder")} value={folderId ?? ""} onChange={(e) => setFolderId(e.target.value || null)}>
            <option value="">{t("notes.noFolder")}</option>
            {(folders ?? []).map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
          <TagInput value={tags} onChange={setTags} suggestions={allTags} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1 text-xs">
        {!quick &&
          (["write", "preview"] as const).map((k) => (
            <button type="button" key={k} onClick={() => setTab(k)} className={cn("rounded-lg px-3 py-1", tab === k ? "bg-muted font-medium" : "text-muted-foreground")}>
              {t(`notes.${k}`)}
            </button>
          ))}
        <span className="flex-1" />
        <Button type="button" size="sm" variant="ghost" onClick={() => insertAtCursor(`${body && !body.endsWith("\n") ? "\n" : ""}- [ ] `)}>
          <ListChecks /> {t("notes.insertChecklist")}
        </Button>
        {dict.supported && (
          <Button type="button" size="sm" variant={dict.listening ? "destructive" : "ghost"} onClick={() => (dict.listening ? dict.stop() : dict.start())}>
            {dict.listening ? <MicOff /> : <Mic />} {dict.listening ? t("notes.stopDictate") : t("notes.dictate")}
          </Button>
        )}
      </div>
      {tab === "write" ? (
        <Textarea
          ref={area}
          value={body}
          onChange={(e) => (setBody(e.target.value), setError(null))}
          placeholder={t("notes.placeholderBody")}
          aria-label={t("notes.placeholderBody")}
          className={quick ? "min-h-32" : "min-h-64 font-mono text-[13px]"}
          autoFocus={quick}
        />
      ) : (
        <div className="min-h-64 rounded-xl border border-border p-3">
          <Markdown text={body} onToggle={(i) => setBody((b) => toggleChecklistItem(b, i))} />
        </div>
      )}
      {dict.listening && <p className="text-xs text-muted-foreground">🎙 {dict.interim || t("notes.listening")}</p>}
      {error && <p className="text-xs text-red-500" role="alert">{error}</p>}
      {!quick && (
        <>
          <AttachmentsPanel items={myFiles} ensureNote={ensureNote} />
          <LinksPanel noteId={noteId} ensureNote={ensureNote} />
          <AiPanel
            text={`${title}\n\n${body}`.trim()}
            folders={(folders ?? []).map((f) => f.name)}
            tags={allTags}
            onInsert={(md) => setBody((b) => md + b)}
            onClassify={applyClassify}
          />
        </>
      )}
      <div className="flex items-center justify-between gap-2">
        {noteId ? (
          <Button
            type="button"
            variant={confirmDel ? "destructive" : "ghost"}
            onClick={async () => {
              if (!confirmDel) return setConfirmDel(true);
              await deleteNoteDeep(noteId);
              toast(t("common.deleted"));
              onDone();
            }}
          >
            {confirmDel ? t("common.confirmDelete") : t("common.delete")}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onDone}>
            {t("common.cancel")}
          </Button>
          <Button type="submit">{t("common.save")}</Button>
        </div>
      </div>
    </form>
  );
}
