"use client";
import { useMemo, useState } from "react";
import { format } from "date-fns";
import { Pin, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useRows } from "@/lib/hooks/use-data";
import { useDateLocale, useT } from "@/lib/i18n";
import type { Note } from "@/lib/types";
import { saveNote } from "@/features/core/services";
import { Markdown, NoteForm } from "./note-form";

function normalize(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

export function NotesPage() {
  const t = useT();
  const loc = useDateLocale();
  const notes = useRows("notes");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Note | "new" | null>(null);

  const list = useMemo(() => {
    if (!notes) return null;
    const terms = normalize(q).split(/\s+/).filter(Boolean);
    return notes
      .filter((n) => {
        const hay = normalize(`${n.title} ${n.content_md}`);
        return terms.every((term) => hay.includes(term));
      })
      .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || b.updated_at.localeCompare(a.updated_at));
  }, [notes, q]);

  if (!list) return <Skeleton className="h-96 rounded-3xl" />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("notes.search")} aria-label={t("notes.search")} />
        </div>
        <Button onClick={() => setOpen("new")}>
          <Plus /> {t("notes.new")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t("notes.phaseHint")}</p>
      {list.length === 0 ? (
        <EmptyState text={q ? t("notes.noResult") : t("notes.empty")} action={!q && <Button size="sm" onClick={() => setOpen("new")}><Plus /> {t("notes.new")}</Button>} />
      ) : (
        <div className="columns-1 gap-4 sm:columns-2 xl:columns-3 [&>*]:mb-4">
          {list.map((n) => (
            <Card key={n.id} className="group relative cursor-pointer break-inside-avoid p-4 transition hover:shadow-md" onClick={() => setOpen(n)}>
              <button
                aria-label={n.is_pinned ? t("notes.unpin") : t("notes.pin")}
                onClick={(e) => {
                  e.stopPropagation();
                  void saveNote(n.id, { title: n.title, content_md: n.content_md, is_pinned: !n.is_pinned });
                }}
                className={`absolute right-3 top-3 rounded-lg p-1.5 ${n.is_pinned ? "text-primary" : "text-muted-foreground opacity-0 group-hover:opacity-100"}`}
              >
                <Pin className="size-4" />
              </button>
              <h3 className="pr-8 font-semibold">{n.title || "—"}</h3>
              <div className="mt-1 max-h-56 overflow-hidden text-muted-foreground">
                <Markdown text={n.content_md.slice(0, 1200)} />
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">{format(new Date(n.updated_at), "d MMM yyyy, HH:mm", { locale: loc })}</p>
            </Card>
          ))}
        </div>
      )}
      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)} title={open === "new" ? t("notes.new") : t("common.edit")} className="sm:max-w-2xl">
        {open && <NoteForm note={open === "new" ? undefined : open} onDone={() => setOpen(null)} />}
      </Dialog>
    </div>
  );
}
