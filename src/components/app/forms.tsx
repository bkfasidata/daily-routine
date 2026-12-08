"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { useT } from "@/lib/i18n";
import { toDateKey } from "@/lib/dates";
import type { Activity, GoalMetric, GoalPeriod } from "@/lib/types";
import { addGoal, logTime } from "@/features/core/services";
import { notifyXp } from "./xp-toast";

export function TimeLogForm({ onDone, defaultActivity = "english" }: { onDone: () => void; defaultActivity?: Activity }) {
  const t = useT();
  const [activity, setActivity] = useState<Activity>(defaultActivity);
  const [minutes, setMinutes] = useState("30");
  const [date, setDate] = useState(toDateKey());
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const m = Number(minutes);
        if (!(m >= 1 && m <= 1440)) return setError(t("time.invalid"));
        try {
          const { gained } = await logTime({ activity, minutes: m, date, note: note.trim() || null });
          toast.success(t("common.saved"));
          notifyXp(gained);
          onDone();
        } catch {
          setError(t("time.invalid"));
        }
      }}
    >
      <Field label={t("time.activity")} group>
        <div className="grid grid-cols-3 gap-2">
          {(["gym", "reading", "english", "work", "study", "other"] as const).map((a) => (
            <button type="button" key={a} onClick={() => setActivity(a)} className={`h-10 rounded-xl border text-sm ${activity === a ? "border-transparent bg-primary text-primary-foreground" : "border-border hover:bg-muted"}`}>
              {t(`time.${a}`)}
            </button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("time.minutes")} error={error}>
          <Input type="number" min={1} max={1440} value={minutes} onChange={(e) => (setMinutes(e.target.value), setError(null))} />
        </Field>
        <Field label={t("task.date")}>
          <Input type="date" value={date} max={toDateKey()} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <Field label={`${t("time.note")} (${t("common.optional")})`}>
        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit">{t("common.save")}</Button>
      </div>
    </form>
  );
}

const METRICS: GoalMetric[] = ["xp", "tasks_done", "habit_checkins", "minutes_gym", "minutes_reading", "minutes_english", "books_finished", "pages_read", "words_learned", "lessons_done"];

export function GoalForm({ onDone }: { onDone: () => void }) {
  const t = useT();
  const [period, setPeriod] = useState<GoalPeriod>("week");
  const [metric, setMetric] = useState<GoalMetric>("minutes_english");
  const [target, setTarget] = useState("300");
  const [title, setTitle] = useState("");
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const n = Number(target);
        if (!(n > 0)) return;
        await addGoal({ title: title || `${t(`goal.m_${metric}`)} · ${t(`goal.${period}`)}`, period, metric, target: n });
        toast.success(t("common.saved"));
        onDone();
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("goal.period")}>
          <Select value={period} onChange={(e) => setPeriod(e.target.value as GoalPeriod)}>
            {(["week", "month", "year"] as const).map((p) => (
              <option key={p} value={p}>
                {t(`goal.${p}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("goal.target")}>
          <Input type="number" min={1} value={target} onChange={(e) => setTarget(e.target.value)} />
        </Field>
      </div>
      <Field label={t("goal.metric")}>
        <Select value={metric} onChange={(e) => setMetric(e.target.value as GoalMetric)}>
          {METRICS.map((m) => (
            <option key={m} value={m}>
              {t(`goal.m_${m}`)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={`${t("common.name")} (${t("common.optional")})`}>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit">{t("common.save")}</Button>
      </div>
    </form>
  );
}
