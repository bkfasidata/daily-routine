"use client";
import { Minus, Plus } from "lucide-react";
import Link from "next/link";
import { DynIcon } from "@/components/ui/icon";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Habit, HabitLog } from "@/lib/types";
import { notifyXp } from "@/components/app/xp-toast";
import { DoneCheck } from "@/features/tasks/components/task-row";
import { isLogDone } from "../lib/habit-logic";
import { setHabitLog, toggleCheck } from "../lib/habit-service";

/** One habit's check-in control for a given day: a tick for "complete" habits, −/+ for quantities. */
export function HabitCheck({ habit, log, date, compact, streak }: { habit: Habit; log?: HabitLog; date: string; compact?: boolean; streak?: number }) {
  const t = useT();
  const done = isLogDone(habit, log);
  const rest = log?.status === "rest";
  const value = log && !rest ? Number(log.value) : 0;
  const step = habit.target_value >= 20 ? 5 : 1;
  return (
    <div className={cn("flex items-center gap-3 rounded-2xl px-2 py-2", !compact && "border border-border bg-card px-3 py-3")}>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: `${habit.color}22`, color: habit.color }}>
        <DynIcon name={habit.icon} className="size-4" />
      </span>
      <Link href={`/habits/detail?id=${habit.id}`} className="min-w-0 flex-1">
        <p className={cn("truncate text-sm font-medium", done && "text-muted-foreground")}>{habit.name}</p>
        <p className="text-xs text-muted-foreground">
          {rest
            ? t("habit.rest")
            : habit.goal_type === "quantity"
              ? `${value}/${habit.target_value} ${habit.unit ?? ""}`
              : done
                ? t("task.done")
                : "—"}
          {streak ? ` · 🔥 ${streak}` : ""}
        </p>
      </Link>
      {habit.goal_type === "quantity" ? (
        <div className="flex items-center gap-1">
          <button aria-label="−" disabled={value <= 0 || rest} onClick={async () => notifyXp(await setHabitLog(habit, date, Math.max(0, value - step)))} className="grid size-8 place-items-center rounded-lg border border-border disabled:opacity-40">
            <Minus className="size-3.5" />
          </button>
          <button aria-label="+" disabled={rest} onClick={async () => notifyXp(await setHabitLog(habit, date, value + step))} className="grid size-8 place-items-center rounded-lg text-white disabled:opacity-40" style={{ background: habit.color }}>
            <Plus className="size-3.5" />
          </button>
        </div>
      ) : (
        <DoneCheck done={done} color={habit.color} label={habit.name} onToggle={async () => !rest && notifyXp(await toggleCheck(habit, date, !done))} />
      )}
    </div>
  );
}
