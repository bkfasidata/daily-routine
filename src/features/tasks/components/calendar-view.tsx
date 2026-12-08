"use client";
import { useMemo, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import type { DatesSetArg, EventClickArg, EventDropArg, EventInput } from "@fullcalendar/core";
import type { DateSelectArg } from "@fullcalendar/core";
import type { EventResizeDoneArg } from "@fullcalendar/interaction";
import viLocale from "@fullcalendar/core/locales/vi";
import { Pie, PieChart, ResponsiveContainer, Cell, Tooltip } from "recharts";
import { PieChart as PieIcon } from "lucide-react";
import { toast } from "sonner";
import { Dialog } from "@/components/ui/dialog";
import { Card } from "@/components/ui/card";
import { Skeleton, EmptyState } from "@/components/ui/states";
import { useAppData, useProfile } from "@/lib/hooks/use-data";
import { useT } from "@/lib/i18n";
import { usePrefs } from "@/lib/stores";
import { lastNDays, toDateKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Task } from "@/lib/types";
import { agenda } from "../lib/agenda";
import { rescheduleTask, saveTask } from "../lib/task-service";
import { TaskForm, type TaskDraft } from "./task-form";
import { minutesByCategory } from "@/features/stats/lib/aggregate";

export function CalendarView() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const data = useAppData();
  const weekStart = useProfile()?.week_start ?? 1;
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const [editing, setEditing] = useState<Task | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [narrow] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches);
  const calRef = useRef<FullCalendar>(null);


  const events: EventInput[] = useMemo(() => {
    if (!data || !range) return [];
    const cats = new Map(data.categories.map((c) => [c.id, c]));
    return agenda(data.tasks, data.occurrences, range.from, range.to)
      .filter((a) => filter === "all" || (a.task.category_id ?? "none") === filter)
      .map((a) => {
        const color = (a.task.category_id && cats.get(a.task.category_id)?.color) || "#4e8a59";
        return {
          id: a.key,
          title: a.task.title,
          start: a.timed ? a.start! : a.date,
          end: a.timed ? (a.end ?? undefined) : undefined,
          allDay: !a.timed,
          backgroundColor: color,
          textColor: "#fff",
          classNames: a.done ? ["is-done"] : [],
          extendedProps: { taskId: a.task.id, date: a.date },
        };
      });
  }, [data, range, filter]);

  const byCategory = useMemo(() => {
    if (!data) return [];
    const days = lastNDays(7);
    const m = minutesByCategory(data, days[0], days[6]);
    const cats = new Map(data.categories.map((c) => [c.id, c]));
    return [...m.entries()].map(([id, minutes]) => ({ name: cats.get(id)?.name ?? "—", color: cats.get(id)?.color ?? "#94a3b8", minutes })).sort((a, b) => b.minutes - a.minutes);
  }, [data]);

  if (!data) return <Skeleton className="h-[70vh] rounded-3xl" />;
  const findTask = (id: string) => data.tasks.find((x) => x.id === id);

  const onDrop = async (arg: EventDropArg | EventResizeDoneArg) => {
    const task = findTask(arg.event.extendedProps.taskId as string);
    if (!task || !arg.event.start) return arg.revert();
    try {
      if (task.rrule && task.start_at) {
        // shift the whole series by the same amount
        const delta = arg.event.start.getTime() - (arg.oldEvent.start?.getTime() ?? arg.event.start.getTime());
        const newStart = new Date(Date.parse(task.start_at) + delta);
        const dur = arg.event.end ? arg.event.end.getTime() - arg.event.start.getTime() : null;
        await rescheduleTask(task, newStart, dur != null ? new Date(newStart.getTime() + dur) : null, arg.event.allDay);
      } else if (arg.event.allDay && !task.start_at) {
        await saveTask(task.id, { due_date: toDateKey(arg.event.start) });
      } else {
        await rescheduleTask(task, arg.event.start, arg.event.end ?? (arg.event.allDay ? null : new Date(arg.event.start.getTime() + 3600_000)), arg.event.allDay);
      }
      toast.success(t("common.saved"));
    } catch {
      arg.revert();
      toast.error(t("common.error"));
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
      <Card className="p-3 sm:p-5">
        <div className="mb-3 flex flex-wrap gap-2">
          <button onClick={() => setFilter("all")} className={cn("rounded-full border px-3 py-1 text-xs", filter === "all" ? "border-transparent bg-foreground text-background" : "border-border")}>
            {t("task.filterAll")}
          </button>
          {data.categories.map((c) => (
            <button key={c.id} onClick={() => setFilter(c.id)} className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs", filter === c.id ? "border-transparent text-white" : "border-border")} style={filter === c.id ? { background: c.color } : undefined}>
              <span className="size-2 rounded-full" style={{ background: filter === c.id ? "#fff" : c.color }} />
              {c.name}
            </button>
          ))}
        </div>
        <FullCalendar
          ref={calRef}
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          initialView={narrow ? "timeGridDay" : "timeGridWeek"}
          headerToolbar={narrow ? { left: "prev,next", center: "title", right: "timeGridDay,dayGridMonth,listWeek" } : { left: "prev,next today", center: "title", right: "timeGridDay,timeGridWeek,dayGridMonth,listWeek" }}
          buttonText={{ today: t("cal.today"), day: t("cal.day"), week: t("cal.week"), month: t("cal.month"), list: t("cal.list") }}
          locale={locale === "vi" ? viLocale : "en"}
          firstDay={weekStart}
          height="auto"
          contentHeight={narrow ? 560 : 680}
          nowIndicator
          editable
          selectable
          selectMirror
          dayMaxEvents={3}
          slotMinTime="05:00:00"
          scrollTime="07:00:00"
          events={events}
          datesSet={(arg: DatesSetArg) => {
            const end = new Date(arg.end.getTime() - 1);
            const next = { from: toDateKey(arg.start), to: toDateKey(end) };
            setRange((r) => (r && r.from === next.from && r.to === next.to ? r : next));
          }}
          select={(arg: DateSelectArg) => {
            setDraft({ start: arg.start, end: arg.allDay ? undefined : arg.end, allDay: arg.allDay });
            calRef.current?.getApi().unselect();
          }}
          eventClick={(arg: EventClickArg) => setEditing(findTask(arg.event.extendedProps.taskId as string) ?? null)}
          eventDrop={onDrop}
          eventResize={onDrop}
        />
      </Card>

      <Card>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <PieIcon className="size-4" /> {t("task.timeByCategory")}
        </h2>
        {byCategory.length === 0 ? (
          <EmptyState text={t("task.noTimeData")} />
        ) : (
          <>
            <div className="h-48">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={byCategory} dataKey="minutes" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>
                    {byCategory.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => [`${v} ${t("common.min")}`, ""]} contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-3 space-y-1.5 text-sm">
              {byCategory.map((d) => (
                <li key={d.name} className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full" style={{ background: d.color }} />
                    {d.name}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {Math.floor(d.minutes / 60)}h {d.minutes % 60}m
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)} title={t("task.new")}>
        {draft && <TaskForm draft={draft} onDone={() => setDraft(null)} />}
      </Dialog>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={t("task.edit")}>
        {editing && <TaskForm task={editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </div>
  );
}
