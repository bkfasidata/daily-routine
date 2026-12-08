"use client";
import { useMemo } from "react";
import { format } from "date-fns";
import { addDaysKey, dayOfWeek, toDateKey } from "@/lib/dates";
import { useDateLocale } from "@/lib/i18n";

/** GitHub-style contribution grid: one column per week, Monday at the top. */
export function Heatmap({
  values,
  color = "var(--primary)",
  weeks = 53,
  today = toDateKey(),
  label,
}: {
  values: Map<string, number>; // date → 0..1
  color?: string;
  weeks?: number;
  today?: string;
  label?: (date: string, v: number) => string;
}) {
  const loc = useDateLocale();
  const { cols, months } = useMemo(() => {
    const offset = (dayOfWeek(today) + 6) % 7; // days since Monday
    const start = addDaysKey(today, -(weeks - 1) * 7 - offset);
    const cols: string[][] = [];
    const months: { i: number; label: string }[] = [];
    let d = start;
    for (let w = 0; w < weeks; w++) {
      const col: string[] = [];
      for (let i = 0; i < 7; i++) {
        col.push(d);
        d = addDaysKey(d, 1);
      }
      if (col[0].slice(8) <= "07") months.push({ i: w, label: format(new Date(`${col[0]}T00:00`), "MMM", { locale: loc }) });
      cols.push(col);
    }
    return { cols, months };
  }, [today, weeks, loc]);
  const cell = 12;
  const gap = 3;
  return (
    <div className="overflow-x-auto">
      <svg width={cols.length * (cell + gap)} height={7 * (cell + gap) + 16} role="img" aria-label="Heatmap" className="block">
        {months.map((m) => (
          <text key={m.i} x={m.i * (cell + gap)} y={10} fontSize={10} fill="var(--muted-foreground)">
            {m.label}
          </text>
        ))}
        {cols.map((col, ci) =>
          col.map((date, ri) => {
            if (date > today) return null;
            const v = values.get(date) ?? 0;
            return (
              <rect key={date} x={ci * (cell + gap)} y={16 + ri * (cell + gap)} width={cell} height={cell} rx={3} fill={v > 0 ? color : "var(--muted)"} fillOpacity={v > 0 ? 0.25 + 0.75 * v : 1}>
                <title>{label ? label(date, v) : `${date}: ${Math.round(v * 100)}%`}</title>
              </rect>
            );
          }),
        )}
      </svg>
    </div>
  );
}
