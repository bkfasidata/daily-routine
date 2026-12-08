"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { COLOR_CHOICES, DynIcon, HABIT_ICON_CHOICES } from "@/components/ui/icon";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { usePrefs } from "@/lib/stores";
import type { FrequencyType, Habit } from "@/lib/types";
import { HABIT_PRESETS, createHabit, deleteHabit, saveHabit } from "../lib/habit-service";

const DOW_VI = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const DOW_EN = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function HabitForm({ habit, onDone }: { habit?: Habit; onDone: () => void }) {
  const t = useT();
  const [name, setName] = useState(habit?.name ?? "");
  const [icon, setIcon] = useState(habit?.icon ?? "sparkles");
  const [color, setColor] = useState(habit?.color ?? COLOR_CHOICES[0]);
  const [goalType, setGoalType] = useState<Habit["goal_type"]>(habit?.goal_type ?? "check");
  const [target, setTarget] = useState(String(habit?.target_value ?? 1));
  const [unit, setUnit] = useState(habit?.unit ?? "");
  const [track, setTrack] = useState<string>(habit?.track ?? "");
  const [freq, setFreq] = useState<FrequencyType>(habit?.frequency_type ?? "daily");
  const [days, setDays] = useState<number[]>(habit?.frequency_days?.length ? habit.frequency_days : [1, 2, 3, 4, 5]);
  const [perWeek, setPerWeek] = useState(String(habit?.times_per_week ?? 3));
  const [reminder, setReminder] = useState(habit?.reminder_time ?? "");
  const [error, setError] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const dow = usePrefs((s) => s.locale) === "vi" ? DOW_VI : DOW_EN;

  const applyPreset = (p: (typeof HABIT_PRESETS)[number]) => {
    setName(p.name);
    setIcon(p.icon);
    setColor(p.color);
    setGoalType(p.goal_type);
    setTarget(String(p.target_value));
    setUnit(p.unit ?? "");
    setTrack(p.track ?? "");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError(t("habit.nameRequired"));
    if (freq === "weekdays" && days.length === 0) return setError(t("habit.weekdays"));
    const data = {
      name,
      icon,
      color,
      goal_type: goalType,
      target_value: goalType === "quantity" ? Math.max(0.01, Number(target) || 1) : 1,
      unit: goalType === "quantity" ? unit.trim() || null : null,
      track: (goalType === "quantity" && track ? track : null) as Habit["track"],
      frequency_type: freq,
      frequency_days: freq === "weekdays" ? [...days].sort() : [],
      times_per_week: freq === "times_per_week" ? Math.min(7, Math.max(1, Number(perWeek) || 1)) : null,
      reminder_time: reminder || null,
    };
    if (habit) await saveHabit(habit.id, data);
    else await createHabit(data);
    toast.success(t("common.saved"));
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {!habit && (
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">{t("habit.suggestions")}</p>
          <div className="flex flex-wrap gap-2">
            {HABIT_PRESETS.map((p) => (
              <button type="button" key={p.name} onClick={() => applyPreset(p)} className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs hover:bg-muted">
                <DynIcon name={p.icon} className="size-3.5" style={{ color: p.color }} />
                {p.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <Field label={t("common.name")} error={error}>
        <Input autoFocus value={name} onChange={(e) => (setName(e.target.value), setError(null))} maxLength={80} />
      </Field>
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("common.icon")}</p>
        <div className="flex flex-wrap gap-1.5">
          {HABIT_ICON_CHOICES.map((i) => (
            <button type="button" key={i} aria-label={i} onClick={() => setIcon(i)} className={cn("grid size-9 place-items-center rounded-xl border", icon === i ? "border-transparent text-white" : "border-border hover:bg-muted")} style={icon === i ? { background: color } : undefined}>
              <DynIcon name={i} className="size-4" />
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("common.color")}</p>
        <div className="flex flex-wrap gap-2">
          {COLOR_CHOICES.map((c) => (
            <button type="button" key={c} aria-label={c} onClick={() => setColor(c)} className={cn("size-7 rounded-full ring-offset-2 ring-offset-card", color === c && "ring-2 ring-foreground")} style={{ background: c }} />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("habit.goalType")}>
          <Select value={goalType} onChange={(e) => setGoalType(e.target.value as Habit["goal_type"])}>
            <option value="check">{t("habit.check")}</option>
            <option value="quantity">{t("habit.quantity")}</option>
          </Select>
        </Field>
        {goalType === "quantity" && (
          <div className="grid grid-cols-2 gap-2">
            <Field label={t("habit.target")}>
              <Input type="number" min={0.01} step="any" value={target} onChange={(e) => setTarget(e.target.value)} />
            </Field>
            <Field label={t("habit.unit")}>
              <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="phút" maxLength={20} />
            </Field>
          </div>
        )}
      </div>
      {goalType === "quantity" && (
        <Field label={t("habit.track")}>
          <Select value={track} onChange={(e) => setTrack(e.target.value)}>
            <option value="">{t("habit.trackNone")}</option>
            <option value="gym">{t("dash.gym")}</option>
            <option value="reading">{t("dash.reading")}</option>
            <option value="english">{t("dash.english")}</option>
          </Select>
        </Field>
      )}
      <Field label={t("habit.frequency")}>
        <Select value={freq} onChange={(e) => setFreq(e.target.value as FrequencyType)}>
          <option value="daily">{t("habit.daily")}</option>
          <option value="weekdays">{t("habit.weekdays")}</option>
          <option value="times_per_week">{t("habit.timesPerWeek")}</option>
        </Select>
      </Field>
      {freq === "weekdays" && (
        <div className="flex gap-1.5">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <button type="button" key={d} onClick={() => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))} className={cn("h-9 flex-1 rounded-xl border text-xs font-medium", days.includes(d) ? "border-transparent bg-primary text-primary-foreground" : "border-border")}>
              {dow[d]}
            </button>
          ))}
        </div>
      )}
      {freq === "times_per_week" && (
        <Field label={t("habit.timesPerWeek")}>
          <Input type="number" min={1} max={7} value={perWeek} onChange={(e) => setPerWeek(e.target.value)} />
        </Field>
      )}
      <Field label={`${t("habit.reminder")} (${t("common.optional")})`}>
        <Input type="time" value={reminder} onChange={(e) => setReminder(e.target.value)} />
      </Field>
      <div className="flex items-center justify-between gap-2 pt-2">
        {habit ? (
          <Button
            type="button"
            variant={confirmDel ? "destructive" : "ghost"}
            onClick={async () => {
              if (!confirmDel) return setConfirmDel(true);
              await deleteHabit(habit.id);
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
          <Button type="submit">{t("common.save")}</Button>
        </div>
      </div>
    </form>
  );
}
