"use client";
import type { MuscleGroup } from "@/lib/types";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Fill = Partial<Record<MuscleGroup, string>>;
type Shape = { m: MuscleGroup | null; el: "e" | "r"; a: number[] };

// simple front/back body diagram (original artwork); each muscle is a few ellipses/rects
const FRONT: Shape[] = [
  { m: null, el: "e", a: [50, 14, 9, 10] },
  { m: null, el: "r", a: [46, 22, 8, 8, 3] },
  { m: "shoulders", el: "e", a: [31, 39, 7.5, 6.5] },
  { m: "shoulders", el: "e", a: [69, 39, 7.5, 6.5] },
  { m: "chest", el: "e", a: [42, 46, 8.5, 7] },
  { m: "chest", el: "e", a: [58, 46, 8.5, 7] },
  { m: "biceps", el: "e", a: [26, 58, 4.5, 9] },
  { m: "biceps", el: "e", a: [74, 58, 4.5, 9] },
  { m: "forearms", el: "e", a: [22, 79, 4, 10] },
  { m: "forearms", el: "e", a: [78, 79, 4, 10] },
  { m: "abs", el: "r", a: [42, 55, 16, 30, 5] },
  { m: null, el: "e", a: [36, 70, 4, 11] },
  { m: null, el: "e", a: [64, 70, 4, 11] },
  { m: "glutes", el: "e", a: [50, 92, 13, 6] },
  { m: "quads", el: "e", a: [43, 116, 6.5, 18] },
  { m: "quads", el: "e", a: [57, 116, 6.5, 18] },
  { m: "calves", el: "e", a: [43, 158, 4.5, 13] },
  { m: "calves", el: "e", a: [57, 158, 4.5, 13] },
];
const BACK: Shape[] = [
  { m: null, el: "e", a: [50, 14, 9, 10] },
  { m: null, el: "r", a: [46, 22, 8, 8, 3] },
  { m: "shoulders", el: "e", a: [31, 39, 7.5, 6.5] },
  { m: "shoulders", el: "e", a: [69, 39, 7.5, 6.5] },
  { m: "back", el: "r", a: [37, 34, 26, 26, 8] },
  { m: "back", el: "r", a: [42, 58, 16, 24, 5] },
  { m: "triceps", el: "e", a: [26, 58, 4.5, 9] },
  { m: "triceps", el: "e", a: [74, 58, 4.5, 9] },
  { m: "forearms", el: "e", a: [22, 79, 4, 10] },
  { m: "forearms", el: "e", a: [78, 79, 4, 10] },
  { m: "glutes", el: "e", a: [44, 96, 7, 8] },
  { m: "glutes", el: "e", a: [56, 96, 7, 8] },
  { m: "hamstrings", el: "e", a: [43, 122, 6, 15] },
  { m: "hamstrings", el: "e", a: [57, 122, 6, 15] },
  { m: "calves", el: "e", a: [43, 156, 5, 12] },
  { m: "calves", el: "e", a: [57, 156, 5, 12] },
];

function Figure({ shapes, fill, label }: { shapes: Shape[]; fill: Fill; label: string }) {
  return (
    <svg viewBox="10 0 80 175" className="h-full w-auto" role="img" aria-label={label}>
      {shapes.map((s, i) => {
        const color = (s.m && fill[s.m]) || "var(--muted)";
        const common = { fill: color, stroke: "var(--border)", strokeWidth: 0.6, className: "transition-colors duration-300" };
        if (s.el === "e") return <ellipse key={i} cx={s.a[0]} cy={s.a[1]} rx={s.a[2]} ry={s.a[3]} {...common} />;
        return <rect key={i} x={s.a[0]} y={s.a[1]} width={s.a[2]} height={s.a[3]} rx={s.a[4]} {...common} />;
      })}
    </svg>
  );
}

/** Front + back body; pass a fill colour per muscle. */
export function MuscleMap({ fill, className }: { fill: Fill; className?: string }) {
  const t = useT();
  const names = Object.keys(fill)
    .map((m) => t(`gym.muscles.${m as MuscleGroup}`))
    .join(", ");
  return (
    <div className={cn("flex h-44 items-center justify-center gap-2", className)} title={names}>
      <Figure shapes={FRONT} fill={fill} label={`front: ${names}`} />
      <Figure shapes={BACK} fill={fill} label={`back: ${names}`} />
    </div>
  );
}

export const PRIMARY = "#ef4444";
export const SECONDARY = "#fca5a5";

export function exerciseFill(muscle: MuscleGroup, secondary: MuscleGroup[]): Fill {
  const f: Fill = {};
  for (const m of secondary) f[m] = SECONDARY;
  f[muscle] = PRIMARY;
  return f;
}

/** green (recovered) → amber → red (just trained) */
export function recoveryColor(r: number) {
  if (r >= 0.999) return "#22c55e";
  if (r >= 0.66) return "#84cc16";
  if (r >= 0.33) return "#f59e0b";
  return "#ef4444";
}
