"use client";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { Pin, PinOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Note } from "@/lib/types";
import { deleteNote, saveNote } from "@/features/core/services";

export function Markdown({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("prose-lifeup text-sm leading-relaxed", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  );
}

export function NoteForm({ note, quick, onDone }: { note?: Note; quick?: boolean; onDone: () => void }) {
  const t = useT();
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.content_md ?? "");
  const [pinned, setPinned] = useState(note?.is_pinned ?? false);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [error, setError] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim() && !body.trim()) return setError(t("notes.required"));
        const fallbackTitle = title.trim() || body.trim().split("\n")[0].replace(/^#+\s*/, "").slice(0, 80);
        await saveNote(note?.id ?? null, { title: fallbackTitle, content_md: body, is_pinned: pinned, is_quick: note?.is_quick ?? Boolean(quick) });
        toast.success(t("common.saved"));
        onDone();
      }}
    >
      <div className="flex gap-2">
        <Input value={title} onChange={(e) => (setTitle(e.target.value), setError(null))} placeholder={t("notes.placeholderTitle")} maxLength={200} autoFocus={!quick} />
        <Button type="button" variant={pinned ? "default" : "outline"} size="icon" onClick={() => setPinned(!pinned)} aria-label={pinned ? t("notes.unpin") : t("notes.pin")}>
          {pinned ? <PinOff /> : <Pin />}
        </Button>
      </div>
      {!quick && (
        <div className="flex gap-1 text-xs">
          {(["write", "preview"] as const).map((k) => (
            <button type="button" key={k} onClick={() => setTab(k)} className={cn("rounded-lg px-3 py-1", tab === k ? "bg-muted font-medium" : "text-muted-foreground")}>
              {t(`notes.${k}`)}
            </button>
          ))}
        </div>
      )}
      {tab === "write" ? (
        <Textarea value={body} onChange={(e) => (setBody(e.target.value), setError(null))} placeholder={t("notes.placeholderBody")} className={quick ? "min-h-32" : "min-h-72 font-mono text-[13px]"} autoFocus={quick} />
      ) : (
        <div className="min-h-72 rounded-xl border border-border p-3">
          <Markdown text={body} />
        </div>
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}
      <div className="flex items-center justify-between gap-2">
        {note ? (
          <Button
            type="button"
            variant={confirmDel ? "destructive" : "ghost"}
            onClick={async () => {
              if (!confirmDel) return setConfirmDel(true);
              await deleteNote(note.id);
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
