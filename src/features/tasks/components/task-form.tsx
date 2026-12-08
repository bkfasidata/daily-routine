"use client";
import { useMemo, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { useT } from "@/lib/i18n";
import { useRows } from "@/lib/hooks/use-data";
import type { Priority, Task } from "@/lib/types";
import { buildRRule, parseRepeatKind, type RepeatKind } from "../lib/recurrence";
import { createTask, deleteTask, saveTask, validateTask } from "../lib/task-service";

function localInput(iso: string | null | undefined) {
  return iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : "";
}

export interface TaskDraft {
  start?: Date;
  end?: Date;
  allDay?: boolean;
}

export function TaskForm({ task, draft, onDone }: { task?: Task; draft?: TaskDraft; onDone: () => void }) {
  const t = useT();
  const categories = useRows("categories");
  const sortedCats = useMemo(() => [...(categories ?? [])].sort((a, b) => a.sort_order - b.sort_order), [categories]);
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [categoryId, setCategoryId] = useState<string>(task?.category_id ?? "");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 2);
  const [allDay, setAllDay] = useState(task?.all_day ?? draft?.allDay ?? false);
  const [scheduled, setScheduled] = useState(Boolean(task?.start_at || draft?.start));
  const [start, setStart] = useState(localInput(task?.start_at ?? draft?.start?.toISOString()));
  const [end, setEnd] = useState(localInput(task?.end_at ?? draft?.end?.toISOString()));
  const [dueDate, setDueDate] = useState(task?.due_date ?? "");
  const [repeat, setRepeat] = useState<RepeatKind>(parseRepeatKind(task?.rrule ?? null));
  const [reminder, setReminder] = useState<string>(task?.reminder_minutes != null ? String(task.reminder_minutes) : "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const startIso = scheduled && start ? new Date(allDay ? `${start.slice(0, 10)}T00:00` : start).toISOString() : null;
    const endIso = scheduled && end && !allDay ? new Date(end).toISOString() : null;
    const anchor = startIso ? new Date(startIso) : dueDate ? new Date(`${dueDate}T00:00`) : null;
    const data = {
      title,
      description: description.trim() || null,
      category_id: categoryId || null,
      priority,
      all_day: scheduled ? allDay : false,
      start_at: startIso,
      end_at: endIso,
      due_date: startIso ? null : dueDate || null,
      rrule: anchor ? buildRRule(repeat, { byDay: repeat === "weekly" ? [anchor.getDay()] : undefined }) : null,
      reminder_minutes: reminder === "" || !startIso ? null : Number(reminder),
    };
    const err = validateTask(data);
    if (err) return setError(t(`task.${err}`));
    setBusy(true);
    try {
      if (task) await saveTask(task.id, data);
      else await createTask(data);
      toast.success(t("common.saved"));
      onDone();
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={t("task.title")} error={error}>
        <Input autoFocus value={title} onChange={(e) => (setTitle(e.target.value), setError(null))} maxLength={300} placeholder="VD: Chuẩn bị slide họp khách hàng" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("task.category")}>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">—</option>
            {sortedCats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("task.priority")}>
          <Select value={priority} onChange={(e) => setPriority(Number(e.target.value) as Priority)}>
            {[1, 2, 3, 4].map((p) => (
              <option key={p} value={p}>
                {t(`task.p${p}` as "task.p1")}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={scheduled} onChange={(e) => setScheduled(e.target.checked)} className="size-4 accent-[var(--primary)]" />
          {t("task.start")}
        </label>
        {scheduled && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-4 accent-[var(--primary)]" />
            {t("task.allDay")}
          </label>
        )}
      </div>
      {scheduled ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t("task.start")}>
            <Input type={allDay ? "date" : "datetime-local"} value={allDay ? start.slice(0, 10) : start} onChange={(e) => setStart(e.target.value)} required />
          </Field>
          {!allDay && (
            <Field label={t("task.end")}>
              <Input type="datetime-local" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
            </Field>
          )}
        </div>
      ) : (
        <Field label={t("task.date")}>
          <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("task.repeat")}>
          <Select value={repeat} onChange={(e) => setRepeat(e.target.value as RepeatKind)} disabled={!scheduled && !dueDate}>
            {(["none", "daily", "weekdays", "weekly", "monthly"] as const).map((r) => (
              <option key={r} value={r}>
                {t(`task.r_${r}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("task.reminder")}>
          <Select value={reminder} onChange={(e) => setReminder(e.target.value)} disabled={!scheduled || allDay}>
            <option value="">{t("task.noReminder")}</option>
            {[0, 5, 10, 15, 30, 60].map((m) => (
              <option key={m} value={m}>
                {m} {t("common.min")}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={`${t("task.description")} (${t("common.optional")})`}>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <div className="flex items-center justify-between gap-2 pt-2">
        {task ? (
          <Button
            type="button"
            variant={confirmDel ? "destructive" : "ghost"}
            onClick={async () => {
              if (!confirmDel) return setConfirmDel(true);
              await deleteTask(task.id);
              toast(t("common.deleted"));
              onDone();
            }}
          >
            {confirmDel ? t("common.confirmDelete") : t("common.delete")}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onDone}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={busy}>
            {t("common.save")}
          </Button>
        </div>
      </div>
    </form>
  );
}
