"use client";
import { useState } from "react";
import { BookOpen } from "lucide-react";
import { useRows } from "@/lib/hooks/use-data";
import { cn } from "@/lib/utils";
import type { Book } from "@/lib/types";
import { useAttachmentUrl } from "@/features/notes/components/attachments";

export const ATTACHMENT_PREFIX = "attachment:";

/** Cover from Open Library / a URL, or an uploaded image (stored as an attachment, synced like note files). */
export function BookCover({ book, className }: { book: Pick<Book, "title" | "cover_url">; className?: string }) {
  const attachments = useRows("attachments");
  const attId = book.cover_url?.startsWith(ATTACHMENT_PREFIX) ? book.cover_url.slice(ATTACHMENT_PREFIX.length) : null;
  const att = attId ? (attachments?.find((a) => a.id === attId) ?? null) : null;
  const { url: localUrl } = useAttachmentUrl(att);
  const [failed, setFailed] = useState<string | null>(null);
  const src = attId ? localUrl : book.cover_url;
  return (
    <div className={cn("relative aspect-[2/3] overflow-hidden rounded-xl bg-gradient-to-br from-amber-200 to-orange-300 shadow-sm dark:from-amber-900 dark:to-orange-950", className)}>
      {src && failed !== src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={book.title} loading="lazy" className="size-full object-cover" onError={() => setFailed(src)} />
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-2 p-2 text-center text-amber-950/80 dark:text-amber-100/80">
          <BookOpen className="size-6" />
          <span className="line-clamp-3 text-[11px] font-semibold leading-tight">{book.title}</span>
        </div>
      )}
    </div>
  );
}
