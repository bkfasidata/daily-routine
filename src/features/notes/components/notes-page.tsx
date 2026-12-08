"use client";
import { useMemo, useState } from "react";
import { format } from "date-fns";
import { Check, Folder, FolderPlus, Inbox, ListChecks, Paperclip, Pencil, Pin, Plus, Search, StickyNote, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useRows } from "@/lib/hooks/use-data";
import { useDateLocale, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Note } from "@/lib/types";
import { addFolder, checklistProgress, deleteFolder, matchNote, renameFolder, toggleChecklistItem, updateNote } from "../lib/notes-service";
import { Markdown } from "./markdown";
import { NoteForm } from "./note-form";

type FolderFilter = "all" | "none" | string;

function FolderButton({ active, onClick, icon, label, count }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; count: number }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition md:w-full",
        active ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted",
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-xs opacity-70">{count}</span>
    </button>
  );
}

export function NotesPage() {
  const t = useT();
  const loc = useDateLocale();
  const notes = useRows("notes");
  const folders = useRows("note_folders");
  const attachments = useRows("attachments");
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState<FolderFilter>("all");
  const [tag, setTag] = useState<string | null>(null);
  const [open, setOpen] = useState<Note | "new" | null>(null);
  const [folderDlg, setFolderDlg] = useState<{ id: string | null; name: string } | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  const fileCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of attachments ?? []) if (a.note_id) m.set(a.note_id, (m.get(a.note_id) ?? 0) + 1);
    return m;
  }, [attachments]);
  const tagCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of notes ?? []) for (const x of n.tags ?? []) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [notes]);

  const list = useMemo(() => {
    if (!notes) return null;
    return notes
      .filter((n) => (folder === "all" ? true : folder === "none" ? !n.folder_id : n.folder_id === folder))
      .filter((n) => !tag || (n.tags ?? []).includes(tag))
      .filter((n) => matchNote(n, q))
      .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || b.updated_at.localeCompare(a.updated_at));
  }, [notes, q, folder, tag]);

  if (!list || !folders) return <Skeleton className="h-96 rounded-3xl" />;
  const activeFolder = folders.find((f) => f.id === folder);
  const count = (f: FolderFilter) => notes!.filter((n) => (f === "all" ? true : f === "none" ? !n.folder_id : n.folder_id === f)).length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="min-w-0 space-y-2" aria-label={t("notes.folders")}>
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("notes.folders")}</span>
          <Button size="icon-sm" variant="ghost" aria-label={t("notes.newFolder")} onClick={() => setFolderDlg({ id: null, name: "" })}>
            <FolderPlus />
          </Button>
        </div>
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 md:flex-col md:overflow-visible">
          <FolderButton active={folder === "all"} onClick={() => setFolder("all")} icon={<StickyNote className="size-4" />} label={t("notes.allNotes")} count={count("all")} />
          <FolderButton active={folder === "none"} onClick={() => setFolder("none")} icon={<Inbox className="size-4" />} label={t("notes.noFolder")} count={count("none")} />
          {folders
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((f) => (
              <FolderButton key={f.id} active={folder === f.id} onClick={() => setFolder(f.id)} icon={<Folder className="size-4" />} label={f.name} count={count(f.id)} />
            ))}
        </div>
        {tagCounts.length > 0 && (
          <div className="hidden space-y-1 pt-2 md:block">
            <span className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("notes.tags")}</span>
            <div className="flex flex-wrap gap-1">
              {tagCounts.map(([x, n]) => (
                <button key={x} aria-pressed={tag === x} onClick={() => setTag(tag === x ? null : x)} className={cn("rounded-full px-2 py-0.5 text-xs", tag === x ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>
                  #{x} <span className="opacity-60">{n}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("notes.search")} aria-label={t("notes.search")} />
          </div>
          {activeFolder && (
            <>
              <Button variant="outline" size="icon" aria-label={t("notes.renameFolder")} onClick={() => setFolderDlg({ id: activeFolder.id, name: activeFolder.name })}>
                <Pencil />
              </Button>
              <Button
                variant={confirmDel ? "destructive" : "outline"}
                size={confirmDel ? "default" : "icon"}
                aria-label={t("notes.deleteFolder")}
                onBlur={() => setConfirmDel(false)}
                onClick={async () => {
                  if (!confirmDel) return setConfirmDel(true);
                  await deleteFolder(activeFolder.id);
                  setConfirmDel(false);
                  setFolder("all");
                }}
              >
                {confirmDel ? t("common.confirmDelete") : <Trash2 />}
              </Button>
            </>
          )}
          <Button onClick={() => setOpen("new")}>
            <Plus /> {t("notes.new")}
          </Button>
        </div>
        {tag && (
          <div className="flex items-center gap-2 text-sm">
            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs text-primary-foreground">
              #{tag}
              <button aria-label={t("common.delete")} onClick={() => setTag(null)}>
                <X className="size-3" />
              </button>
            </span>
          </div>
        )}
        {tagCounts.length > 0 && (
          <div className="-mx-1 flex gap-1 overflow-x-auto px-1 md:hidden">
            {tagCounts.slice(0, 20).map(([x]) => (
              <button key={x} onClick={() => setTag(tag === x ? null : x)} className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs", tag === x ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                #{x}
              </button>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">{t("notes.phaseHint")}</p>
        {list.length === 0 ? (
          <EmptyState
            text={q || tag ? t("notes.noResult") : t("notes.empty")}
            action={!q && !tag && <Button size="sm" onClick={() => setOpen("new")}><Plus /> {t("notes.new")}</Button>}
          />
        ) : (
          <div className="columns-1 gap-4 sm:columns-2 xl:columns-3 [&>*]:mb-4">
            {list.map((n) => {
              const cl = checklistProgress(n.content_md);
              const files = fileCount.get(n.id) ?? 0;
              return (
                <Card key={n.id} data-testid="note-card" className="group relative cursor-pointer break-inside-avoid p-4 transition hover:shadow-md" onClick={() => setOpen(n)}>
                  <button
                    aria-label={n.is_pinned ? t("notes.unpin") : t("notes.pin")}
                    onClick={(e) => {
                      e.stopPropagation();
                      void updateNote(n.id, { is_pinned: !n.is_pinned });
                    }}
                    className={`absolute right-3 top-3 rounded-lg p-1.5 ${n.is_pinned ? "text-primary" : "text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100"}`}
                  >
                    <Pin className="size-4" />
                  </button>
                  <h3 className="pr-8 font-semibold">{n.title || "—"}</h3>
                  <div className="mt-1 max-h-56 overflow-hidden text-muted-foreground">
                    <Markdown text={n.content_md.slice(0, 1200)} onToggle={(i) => void updateNote(n.id, { content_md: toggleChecklistItem(n.content_md, i) })} />
                  </div>
                  {(n.tags ?? []).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {n.tags.map((x) => (
                        <button
                          key={x}
                          onClick={(e) => (e.stopPropagation(), setTag(x))}
                          className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] text-primary"
                        >
                          #{x}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
                    <span>{format(new Date(n.updated_at), "d MMM yyyy, HH:mm", { locale: loc })}</span>
                    {cl.total > 0 && (
                      <span className={cn("inline-flex items-center gap-1", cl.done === cl.total && "text-emerald-600")}>
                        {cl.done === cl.total ? <Check className="size-3" /> : <ListChecks className="size-3" />}
                        {cl.done}/{cl.total}
                      </span>
                    )}
                    {files > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Paperclip className="size-3" />
                        {files}
                      </span>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)} title={open === "new" ? t("notes.new") : t("common.edit")} className="sm:max-w-3xl">
        {open && (
          <NoteForm
            key={open === "new" ? "new" : open.id}
            note={open === "new" ? undefined : open}
            defaultFolder={folder !== "all" && folder !== "none" ? folder : null}
            onDone={() => setOpen(null)}
          />
        )}
      </Dialog>
      <Dialog open={folderDlg !== null} onOpenChange={(o) => !o && setFolderDlg(null)} title={folderDlg?.id ? t("notes.renameFolder") : t("notes.newFolder")}>
        {folderDlg && (
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!folderDlg.name.trim()) return;
              if (folderDlg.id) await renameFolder(folderDlg.id, folderDlg.name);
              else setFolder((await addFolder(folderDlg.name)).id);
              setFolderDlg(null);
            }}
          >
            <Input autoFocus aria-label={t("common.name")} value={folderDlg.name} maxLength={80} onChange={(e) => setFolderDlg({ ...folderDlg, name: e.target.value })} />
            <Button type="submit">{t("common.save")}</Button>
          </form>
        )}
      </Dialog>
    </div>
  );
}
