"use client";
import { useId } from "react";
import { cn } from "@/lib/utils";

// Hand-drawn style plant and stone illustrations (SVG, no images), matching the Zen app.
// Colours come from CSS variables so they follow light / dark mode.

const LEAF = ["var(--leaf-1)", "var(--leaf-2)", "var(--leaf-3)"];

/** Stacked zen stones with a green sprig. */
export function ZenStones({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 150 120" className={cn("h-28 w-auto", className)} aria-hidden="true">
      <defs>
        <radialGradient id={`sh${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#000" stopOpacity="0.12" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`st${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--stone-1)" />
          <stop offset="1" stopColor="var(--stone-2)" />
        </linearGradient>
      </defs>
      <ellipse cx="62" cy="110" rx="58" ry="7" fill={`url(#sh${id})`} />
      <ellipse cx="62" cy="92" rx="40" ry="17" fill={`url(#st${id})`} />
      <ellipse cx="62" cy="66" rx="30" ry="13" fill={`url(#st${id})`} />
      <ellipse cx="62" cy="45" rx="23" ry="10.5" fill={`url(#st${id})`} />
      <ellipse cx="62" cy="28" rx="17" ry="8" fill={`url(#st${id})`} />
      <path d="M98 112c6-25 8-55 22-100" stroke="var(--leaf-stem)" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M120 12c-8 5-10 14-5 22 6-6 8-14 5-22Z" fill={LEAF[1]} />
      <path d="M114 38c-10-1-16 5-17 13 9 1 15-5 17-13Z" fill={LEAF[2]} />
      <path d="M112 44c8-5 16-3 20 4-8 5-15 3-20-4Z" fill={LEAF[0]} />
      <path d="M106 68c-9-2-15 3-17 11 9 2 15-3 17-11Z" fill={LEAF[1]} />
      <path d="M106 72c7-6 15-6 20 0-7 6-14 6-20 0Z" fill={LEAF[2]} />
      <path d="M101 94c7-6 15-6 20 0-7 6-14 6-20 0Z" fill={LEAF[0]} />
    </svg>
  );
}

/** Leafy branch (quote card, corners). */
export function Branch({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 120" className={cn("h-28 w-auto", className)} aria-hidden="true">
      <path d="M20 116C38 85 55 50 78 6" stroke="var(--leaf-stem)" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M78 6c-9 6-11 17-5 26 7-7 9-17 5-26Z" fill={LEAF[1]} />
      <path d="M66 32c-10-3-18 3-21 12 10 3 18-3 21-12Z" fill={LEAF[2]} />
      <path d="M65 36c9-5 18-2 22 6-9 5-17 2-22-6Z" fill={LEAF[0]} />
      <path d="M52 60c-10-2-17 4-19 13 10 2 17-4 19-13Z" fill={LEAF[0]} />
      <path d="M52 64c9-5 18-3 23 5-9 5-18 3-23-5Z" fill={LEAF[2]} />
      <path d="M38 86c-9-1-15 5-16 13 9 1 15-5 16-13Z" fill={LEAF[1]} />
      <path d="M39 89c8-4 16-2 20 5-8 4-16 2-20-5Z" fill={LEAF[0]} />
    </svg>
  );
}

/** Small two-leaf sprig used in empty states and headings. */
export function Sprig({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("size-10", className)} aria-hidden="true">
      <path d="M12 44C18 32 26 20 38 8" stroke="var(--leaf-stem)" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <path d="M38 8c-7 2-10 8-8 14 6-3 9-8 8-14Z" fill={LEAF[1]} />
      <path d="M26 24c-7-2-12 2-14 8 7 2 12-2 14-8Z" fill={LEAF[2]} />
      <path d="M27 27c6-4 12-3 15 2-6 4-12 3-15-2Z" fill={LEAF[0]} />
    </svg>
  );
}
