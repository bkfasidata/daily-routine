"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Download, FileText, Loader2, Mic, Paperclip, Square, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import type { Attachment } from "@/lib/types";
import { addAttachment, deleteAttachment, getAttachmentBlob, MAX_ATTACHMENT } from "../lib/notes-service";

function fmtSize(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Object URL for an attachment: local bytes, or downloaded from Storage when signed in. */
export function useAttachmentUrl(a: Attachment | null) {
  const [state, setState] = useState<{ id: string | null; url: string | null; missing: boolean }>({ id: null, url: null, missing: false });
  useEffect(() => {
    if (!a) return;
    let url: string | null = null;
    let alive = true;
    getAttachmentBlob(a)
      .then((b) => {
        if (!alive) return;
        if (!b) return setState({ id: a.id, url: null, missing: true });
        url = URL.createObjectURL(b);
        setState({ id: a.id, url, missing: false });
      })
      .catch(() => alive && setState({ id: a.id, url: null, missing: true }));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [a]);
  if (!a || state.id !== a.id) return { url: null, loading: Boolean(a), missing: false };
  return { url: state.url, loading: false, missing: state.missing };
}

function AttachmentItem({ a }: { a: Attachment }) {
  const t = useT();
  const { url, loading, missing } = useAttachmentUrl(a);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-border p-2">
      {a.kind === "image" && url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={a.name} className="max-h-56 w-full rounded-xl object-contain" />
      )}
      {a.kind === "audio" && url && <audio controls src={url} className="w-full" />}
      <div className="flex items-center gap-2 text-xs">
        <FileText className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate" title={a.name}>
          {a.name} · {fmtSize(a.size)}
        </span>
        {loading && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label={t("notes.downloading")} />}
        {missing && <span className="text-muted-foreground">{t("notes.notAvailable")}</span>}
        {url && (
          <a href={url} download={a.name} className="rounded-lg p-1.5 hover:bg-muted" aria-label={t("notes.open")}>
            <Download className="size-4" />
          </a>
        )}
        <button
          type="button"
          className={confirm ? "rounded-lg px-2 py-1 text-red-500" : "rounded-lg p-1.5 text-muted-foreground hover:bg-muted"}
          aria-label={t("common.delete")}
          onClick={async () => {
            if (!confirm) return setConfirm(true);
            await deleteAttachment(a);
          }}
        >
          {confirm ? t("common.confirmDelete") : <Trash2 className="size-4" />}
        </button>
      </div>
    </div>
  );
}

/**
 * Attachment list + file picker + audio recorder for a note.
 * `ensureNote` saves the note first when it is new, so files always belong to a note.
 */
export function AttachmentsPanel({ items, ensureNote }: { items: Attachment[]; ensureNote: () => Promise<string | null> }) {
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const rec = useRef<{ mr: MediaRecorder; chunks: Blob[]; stream: MediaStream } | null>(null);
  const [recording, setRecording] = useState(false);

  async function addFiles(files: File[]) {
    if (!files.length) return;
    const id = await ensureNote();
    if (!id) return;
    for (const f of files) {
      if (f.size > MAX_ATTACHMENT) {
        toast.error(`${f.name}: ${t("notes.tooLarge")}`);
        continue;
      }
      await addAttachment(id, f, f.name);
    }
  }

  async function toggleRecord() {
    if (recording && rec.current) {
      rec.current.mr.stop();
      return;
    }
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return toast.error(t("notes.noMic"));
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return toast.error(t("notes.noMic"));
    }
    const mr = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = async () => {
      stream.getTracks().forEach((tr) => tr.stop());
      setRecording(false);
      rec.current = null;
      const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
      if (!blob.size) return;
      const id = await ensureNote();
      if (!id) return;
      const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
      const name = `voice-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.${ext}`;
      try {
        await addAttachment(id, blob, name);
      } catch {
        toast.error(t("notes.tooLarge"));
      }
    };
    rec.current = { mr, chunks, stream };
    mr.start();
    setRecording(true);
  }

  useEffect(() => () => rec.current?.mr.state === "recording" ? rec.current.mr.stop() : undefined, []);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">{t("notes.attachments")}</span>
        <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
          <Paperclip /> {t("notes.attach")}
        </Button>
        <Button type="button" size="sm" variant={recording ? "destructive" : "outline"} onClick={toggleRecord}>
          {recording ? <Square /> : <Mic />} {recording ? t("notes.stopRecord") : t("notes.record")}
        </Button>
        {recording && <span className="animate-pulse text-xs text-red-500">● {t("notes.recording")}</span>}
        <input
          ref={fileRef}
          type="file"
          multiple
          className="hidden"
          data-testid="attach-input"
          onChange={(e) => {
            void addFiles(Array.from(e.target.files ?? [])); // copy: the FileList empties when value is reset
            e.target.value = "";
          }}
        />
      </div>
      {items.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {items.map((a) => (
            <AttachmentItem key={a.id} a={a} />
          ))}
        </div>
      )}
    </div>
  );
}
