"use client";
import { useState } from "react";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { Check, Flag, Repeat } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { useDateLocale, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Category, Task } from "@/lib/types";
import { notifyXp } from "@/components/app/xp-toast";
import { setTaskDone } from "../lib/task-service";
import { TaskForm } from "./task-form";

const PRIORITY_COLOR = ["", "text-slate-400", "text-sky-500", "text-amber-500", "text-red-500"];

export function DoneCheck({ done, onToggle, color, label }: { done: boolean; onToggle: () => void; color?: string; label: string }) {
  return (
    <button
      onClick={onToggle}
      aria-pressed={done}
      aria-label={label}
      className={cn("grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors", done ? "border-transparent" : "border-border hover:border-primary")}
      style={done ? { background: color ?? "var(--primary)" } : undefined}
    >
      {done && (
        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 25 }}>
          <Check className="size-3.5 text-white" strokeWidth={3} />
        </motion.span>
      )}
    </button>
  );
}

export function TaskRow({
  task,
  date,
  done,
  start,
  end,
  category,
  showDate,
}: {
  task: Task;
  date?: string;
  done: boolean;
  start?: Date | null;
  end?: Date | null;
  category?: Category;
  showDate?: boolean;
}) {
  const t = useT();
  const loc = useDateLocale();
  const [edit, setEdit] = useState(false);
  const toggle = async () => notifyXp(await setTaskDone(task, !done, date));
  return (
    <>
      <motion.li layout className="group flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-muted/60">
        <DoneCheck done={done} onToggle={toggle} color={category?.color} label={t("task.markDone")} />
        <button onClick={() => setEdit(true)} className="flex min-w-0 flex-1 flex-col text-left">
          <span className={cn("truncate text-sm font-medium", done && "text-muted-foreground line-through")}>{task.title}</span>
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            {start && (
              <span>
                {format(start, "HH:mm")}
                {end ? `–${format(end, "HH:mm")}` : ""}
              </span>
            )}
            {showDate && (task.due_date || date) && <span>{format(new Date(`${date ?? task.due_date}T00:00`), "EEE d/M", { locale: loc })}</span>}
            {category && (
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-full" style={{ background: category.color }} />
                {category.name}
              </span>
            )}
            {task.rrule && <Repeat className="size-3" />}
          </span>
        </button>
        {task.priority >= 3 && <Flag className={cn("size-4 shrink-0", PRIORITY_COLOR[task.priority])} aria-label={t(`task.p${task.priority}` as "task.p3")} />}
      </motion.li>
      <Dialog open={edit} onOpenChange={setEdit} title={t("task.edit")}>
        <TaskForm task={task} onDone={() => setEdit(false)} />
      </Dialog>
    </>
  );
}
