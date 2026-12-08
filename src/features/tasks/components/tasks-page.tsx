"use client";
import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useAppData } from "@/lib/hooks/use-data";
import { useT } from "@/lib/i18n";
import { addDaysKey, toDateKey } from "@/lib/dates";
import { useUi } from "@/lib/stores";
import { agenda, overdue, unscheduled } from "../lib/agenda";
import { TaskRow } from "./task-row";

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  if (count === 0) return null;
  return (
    <Card className="p-4">
      <h2 className="mb-2 flex items-center gap-2 px-2 text-sm font-semibold">
        {title}
        <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground">{count}</span>
      </h2>
      <ul className="space-y-0.5">{children}</ul>
    </Card>
  );
}

export function TasksPage() {
  const t = useT();
  const data = useAppData();
  const openQuick = useUi((s) => s.openQuickAdd);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const today = toDateKey();

  const groups = useMemo(() => {
    if (!data) return null;
    const match = (title: string, catId: string | null) =>
      (cat === "all" || (catId ?? "none") === cat) && (!q.trim() || title.toLowerCase().includes(q.trim().toLowerCase()));
    const tasks = data.tasks.filter((x) => match(x.title, x.category_id));
    const upcoming = agenda(tasks, data.occurrences, addDaysKey(today, 1), addDaysKey(today, 14)).filter((a) => !a.done);
    const todays = agenda(tasks, data.occurrences, today, today);
    const done = tasks
      .filter((x) => !x.rrule && x.status === "done")
      .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""))
      .slice(0, 30);
    return { late: overdue(tasks, today), todays, upcoming, inbox: unscheduled(tasks), done };
  }, [data, q, cat, today]);

  if (!data || !groups) return <Skeleton className="h-96 rounded-3xl" />;
  const catById = new Map(data.categories.map((c) => [c.id, c]));
  const catOf = (id: string | null) => (id ? catById.get(id) : undefined);
  const empty = groups.late.length + groups.todays.length + groups.upcoming.length + groups.inbox.length + groups.done.length === 0;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("nav.tasks")} aria-label="Search" />
        </div>
        <Select className="w-44" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">{t("task.filterAll")}</option>
          {data.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Button onClick={() => openQuick("task")}>
          <Plus /> {t("task.new")}
        </Button>
      </div>
      {empty ? (
        <EmptyState text={t("task.empty")} action={<Button size="sm" onClick={() => openQuick("task")}><Plus /> {t("task.new")}</Button>} />
      ) : (
        <>
          <Section title={t("task.overdue")} count={groups.late.length}>
            {groups.late.map((x) => (
              <TaskRow key={x.id} task={x} done={false} category={catOf(x.category_id)} showDate />
            ))}
          </Section>
          <Section title={t("common.today")} count={groups.todays.length}>
            {groups.todays.map((a) => (
              <TaskRow key={a.key} task={a.task} date={a.date} done={a.done} start={a.start} end={a.end} category={catOf(a.task.category_id)} />
            ))}
          </Section>
          <Section title={t("task.upcoming")} count={groups.upcoming.length}>
            {groups.upcoming.map((a) => (
              <TaskRow key={a.key} task={a.task} date={a.date} done={a.done} start={a.start} end={a.end} category={catOf(a.task.category_id)} showDate />
            ))}
          </Section>
          <Section title={t("task.inbox")} count={groups.inbox.length}>
            {groups.inbox.map((x) => (
              <TaskRow key={x.id} task={x} done={false} category={catOf(x.category_id)} />
            ))}
          </Section>
          <Section title={t("task.completed")} count={groups.done.length}>
            {groups.done.map((x) => (
              <TaskRow key={x.id} task={x} done category={catOf(x.category_id)} showDate />
            ))}
          </Section>
        </>
      )}
    </div>
  );
}
