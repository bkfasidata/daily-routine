"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ClipboardList, Pencil, Play, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useDateLocale, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { TemplateExercise, WorkoutTemplate } from "@/lib/types";
import { deletePlan, savePlan, startWorkout, type PlanItemInput } from "../lib/gym-service";
import { ExercisePicker, GymTabs, useExercises, useGymData } from "./shared";

const COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899"];

function useDayNames() {
  const loc = useDateLocale();
  // 2026-02-01 is a Sunday
  return useMemo(() => [0, 1, 2, 3, 4, 5, 6].map((d) => format(new Date(2026, 1, 1 + d), "EEEEEE", { locale: loc })), [loc]);
}

function NumBox({ label, value, onChange, step = 1 }: { label: string; value: number | null; onChange: (v: number | null) => void; step?: number }) {
  return (
    <label className="block">
      <span className="mb-0.5 block text-[10px] font-medium uppercase text-muted-foreground">{label}</span>
      <input
        type="number"
        min={0}
        step={step}
        inputMode="decimal"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        className="h-9 w-full rounded-lg border border-border bg-background px-2 text-center text-sm tabular-nums outline-none focus:border-primary"
      />
    </label>
  );
}

function PlanForm({ plan, items, onDone }: { plan?: WorkoutTemplate; items: TemplateExercise[]; onDone: () => void }) {
  const t = useT();
  const ex = useExercises();
  const dayNames = useDayNames();
  const [name, setName] = useState(plan?.name ?? "");
  const [color, setColor] = useState(plan?.color ?? COLORS[0]);
  const [days, setDays] = useState<number[]>(plan?.weekdays ?? []);
  const [list, setList] = useState<PlanItemInput[]>(
    items.sort((a, b) => a.sort_order - b.sort_order).map((i) => ({ id: i.id, exercise_id: i.exercise_id, target_sets: i.target_sets, target_reps: i.target_reps, target_weight: i.target_weight, rest_sec: i.rest_sec })),
  );
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const patch = (i: number, p: Partial<PlanItemInput>) => setList((l) => l.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i: number, d: number) =>
    setList((l) => {
      const j = i + d;
      if (j < 0 || j >= l.length) return l;
      const c = [...l];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return setError(t("gym.planName"));
        await savePlan(plan?.id ?? null, { name, weekdays: days, color, notes: null }, list);
        toast.success(t("common.saved"));
        onDone();
      }}
    >
      <Field label={t("gym.planName")} error={error}>
        <Input value={name} onChange={(e) => (setName(e.target.value), setError(null))} maxLength={120} placeholder="Push / Pull / Legs…" autoFocus />
      </Field>
      <Field label={t("gym.weekdays")} group>
        <div className="flex flex-wrap gap-1.5">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <button
              type="button"
              key={d}
              aria-pressed={days.includes(d)}
              onClick={() => setDays((s) => (s.includes(d) ? s.filter((x) => x !== d) : [...s, d]))}
              className={cn("size-10 rounded-xl border text-sm font-medium capitalize", days.includes(d) ? "border-transparent text-white" : "border-border")}
              style={days.includes(d) ? { background: color } : undefined}
            >
              {dayNames[d]}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t("common.color")} group>
        <div className="flex gap-2">
          {COLORS.map((c) => (
            <button type="button" key={c} aria-label={c} aria-pressed={color === c} onClick={() => setColor(c)} className={cn("size-7 rounded-full", color === c && "ring-2 ring-foreground ring-offset-2 ring-offset-card")} style={{ background: c }} />
          ))}
        </div>
      </Field>
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">{t("gym.planExercises")}</p>
        {list.length === 0 && <p className="text-sm text-muted-foreground">{t("gym.noPlanExercises")}</p>}
        {list.map((it, i) => (
          <div key={`${it.exercise_id}-${i}`} className="rounded-2xl border border-border p-3" data-testid="plan-item">
            <div className="mb-2 flex items-center gap-1">
              <span className="flex-1 text-sm font-medium">{ex?.byId.get(it.exercise_id)?.name ?? t("gym.unknownExercise")}</span>
              <button type="button" aria-label="up" className="rounded-lg p-1 hover:bg-muted" onClick={() => move(i, -1)}>
                <ArrowUp className="size-4" />
              </button>
              <button type="button" aria-label="down" className="rounded-lg p-1 hover:bg-muted" onClick={() => move(i, 1)}>
                <ArrowDown className="size-4" />
              </button>
              <button type="button" aria-label={t("gym.removeExercise")} className="rounded-lg p-1 text-muted-foreground hover:bg-muted" onClick={() => setList((l) => l.filter((_, j) => j !== i))}>
                <X className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <NumBox label={t("gym.targetSets")} value={it.target_sets} onChange={(v) => patch(i, { target_sets: v ?? 1 })} />
              <NumBox label={t("gym.targetReps")} value={it.target_reps} onChange={(v) => patch(i, { target_reps: v ?? 1 })} />
              <NumBox label={t("gym.kg")} value={it.target_weight} onChange={(v) => patch(i, { target_weight: v })} step={0.5} />
              <NumBox label={t("gym.rest")} value={it.rest_sec} onChange={(v) => patch(i, { rest_sec: v ?? 0 })} step={15} />
            </div>
          </div>
        ))}
        <Button type="button" variant="outline" className="w-full" onClick={() => setPicking(true)}>
          <Plus /> {t("gym.addExercise")}
        </Button>
      </div>
      <div className="flex items-center justify-between gap-2">
        {plan ? (
          <Button
            type="button"
            variant={confirm ? "destructive" : "ghost"}
            onClick={async () => {
              if (!confirm) return setConfirm(true);
              await deletePlan(plan.id);
              onDone();
            }}
          >
            {confirm ? t("common.confirmDelete") : t("common.delete")}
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
      <ExercisePicker
        open={picking}
        onClose={() => setPicking(false)}
        exclude={list.map((x) => x.exercise_id)}
        onPick={(id) => setList((l) => [...l, { exercise_id: id, target_sets: 3, target_reps: 10, target_weight: null, rest_sec: 90 }])}
      />
    </form>
  );
}

export function PlansPage() {
  const t = useT();
  const router = useRouter();
  const data = useGymData();
  const ex = useExercises();
  const dayNames = useDayNames();
  const [open, setOpen] = useState<WorkoutTemplate | "new" | null>(null);
  if (!data || !ex) return <Skeleton className="h-96 rounded-3xl" />;
  const plans = [...data.plans].sort((a, b) => a.sort_order - b.sort_order);
  return (
    <div className="space-y-4">
      <GymTabs />
      <div className="flex justify-end">
        <Button onClick={() => setOpen("new")}>
          <Plus /> {t("gym.newPlan")}
        </Button>
      </div>
      {plans.length === 0 ? (
        <EmptyState icon={<ClipboardList />} text={t("gym.noPlans")} action={<Button size="sm" onClick={() => setOpen("new")}><Plus /> {t("gym.newPlan")}</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => {
            const items = data.items.filter((i) => i.template_id === p.id).sort((a, b) => a.sort_order - b.sort_order);
            return (
              <Card key={p.id} className="flex flex-col gap-3 p-4" data-testid="plan-card">
                <div className="flex items-center gap-2">
                  <span className="size-3 rounded-full" style={{ background: p.color }} />
                  <h3 className="flex-1 font-semibold">{p.name}</h3>
                  <Button size="icon-sm" variant="ghost" aria-label={t("gym.editPlan")} onClick={() => setOpen(p)}>
                    <Pencil />
                  </Button>
                </div>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <span key={d} className={cn("flex size-7 items-center justify-center rounded-lg text-[11px] capitalize", p.weekdays.includes(d) ? "font-semibold text-white" : "bg-muted text-muted-foreground")} style={p.weekdays.includes(d) ? { background: p.color } : undefined}>
                      {dayNames[d]}
                    </span>
                  ))}
                </div>
                <ul className="flex-1 space-y-1 text-sm">
                  {items.map((i) => (
                    <li key={i.id} className="flex justify-between gap-2">
                      <span className="truncate">{ex.byId.get(i.exercise_id)?.name ?? t("gym.unknownExercise")}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {i.target_sets}×{i.target_reps}
                        {i.target_weight ? ` @${i.target_weight}kg` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
                <Button
                  variant="secondary"
                  onClick={async () => {
                    const w = await startWorkout(p.id);
                    router.push(`/gym/workout?id=${w.id}`);
                  }}
                >
                  <Play /> {t("gym.startWorkout")}
                </Button>
              </Card>
            );
          })}
        </div>
      )}
      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)} title={open === "new" ? t("gym.newPlan") : t("gym.editPlan")} className="sm:max-w-xl">
        {open && <PlanForm key={open === "new" ? "new" : open.id} plan={open === "new" ? undefined : open} items={open === "new" ? [] : data.items.filter((i) => i.template_id === open.id)} onDone={() => setOpen(null)} />}
      </Dialog>
    </div>
  );
}
