"use client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

/**
 * Markdown view. With `onToggle`, GFM task-list checkboxes become clickable and report their index
 * (in document order), which matches toggleChecklistItem().
 */
export function Markdown({ text, className, onToggle }: { text: string; className?: string; onToggle?: (index: number) => void }) {
  let idx = 0;
  return (
    <div className={cn("prose-lifeup text-sm leading-relaxed", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          a: ({ node, ...p }) => <a {...p} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} />,
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          input: ({ node, ...p }) => {
            if (p.type !== "checkbox") return <input {...p} />;
            const i = idx++;
            return (
              <input
                type="checkbox"
                checked={Boolean(p.checked)}
                disabled={!onToggle}
                readOnly={!onToggle}
                aria-label={`checklist ${i + 1}`}
                className="mr-1.5 size-4 translate-y-0.5 accent-[var(--color-primary)]"
                onClick={(e) => e.stopPropagation()}
                onChange={() => onToggle?.(i)}
              />
            );
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
