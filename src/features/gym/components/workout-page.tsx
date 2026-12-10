"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { ArrowLeft, Check, Clock, Dumbbell, Flag, Info, Plus, Trash2, Trophy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useDateLocale, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Workout, WorkoutSet } from "@/lib/types";
import { notifyXp } from "@/components/app/xp-toast";
import { formatRest, lastPerformance, setVolume, workoutMinutes } from "../lib/gym-logic";
import { addExerciseToWorkout, addSet, deleteSet, deleteWorkout, finishWorkout, removeExerciseFromWorkout, saveWorkoutNotes, updateSet } from "../lib/gym-service";
import { useRest } from "./rest-timer";
import { ExercisePicker, useExercises, useGymData } from "./shared";

function num(v: string) {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function SetRow({ set, active }: { set: WorkoutSet; active: boolean }) {
  const t = useT();
  const [kg, setKg] = useState(String(set.weight_kg));
  const [reps, setReps] = useState(String(set.reps));
  const startRest = useRest((s) => s.start);
  const save = () => {
    const w = num(kg);
    const r = Math.round(num(reps));
    if (w !== set.weight_kg || r !== set.reps) return updateSet(set, { weight_kg: w, reps: r });
  };
  return (
    <div className={cn("grid grid-cols-[2rem_1fr_1fr_2.75rem_2rem] items-center gap-2 rounded-xl px-1 py-1", set.done && "bg-emerald-500/10")}>
      <span className="text-center text-sm font-semibold text-muted-foreground">{set.set_no}</span>
      <input
        aria-label={`${t("gym.kg")} ${set.set_no}`}
        inputMode="decimal"
        value={kg}
        onChange={(e) => setKg(e.target.value.replace(/[^\d.,]/g, ""))}
        onBlur={save}
        className="h-10 w-full rounded-lg border border-border bg-background text-center text-sm tabular-nums outline-none focus:border-primary"
      />
      <input
        aria-label={`${t("gym.reps")} ${set.set_no}`}
        inputMode="numeric"
        value={reps}
        onChange={(e) => setReps(e.target.value.replace(/\D/g, ""))}
        onBlur={save}
        className="h-10 w-full rounded-lg border border-border bg-background text-center text-sm tabular-nums outline-none focus:border-primary"
      />
      <button
        aria-label={t("gym.markSet", { n: set.set_no })}
        aria-pressed={set.done}
        onClick={async () => {
          const done = !set.done;
          await updateSet(set, { weight_kg: num(kg), reps: Math.round(num(reps)), done });
          if (done && active && set.rest_sec > 0) startRest(set.rest_sec);
        }}
        className={cn("flex h-10 items-center justify-center rounded-lg border transition", set.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-border hover:bg-muted")}
      >
        <Check className="size-5" />
      </button>
      <button aria-label={`${t("common.delete")} ${set.set_no}`} onClick={() => deleteSet(set.id)} className="flex h-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted">
        <X className="size-4" />
      </button>
    </div>
  );
}

function Elapsed({ w }: { w: Workout }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (w.ended_at) return;
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [w.ended_at]);
  const sec = Math.max(0, ((w.ended_at ? new Date(w.ended_at) : now).getTime() - new Date(w.started_at).getTime()) / 1000);
  return <span className="tabular-nums">{sec >= 3600 ? `${Math.floor(sec / 3600)}:${formatRest(sec % 3600).padStart(5, "0")}` : formatRest(sec)}</span>;
}

export function WorkoutPage({ id }: { id: string }) {
  const t = useT();
  const loc = useDateLocale();
  const router = useRouter();
  const data = useGymData();
  const ex = useExercises();
  const [picking, setPicking] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<string | null>(null);

  const w = data?.workouts.find((x) => x.id === id);
  const groups = useMemo(() => {
    if (!data) return [];
    const mine = data.sets.filter((s) => s.workout_id === id);
    const m = new Map<string, WorkoutSet[]>();
    for (const s of mine.sort((a, b) => a.exercise_order - b.exercise_order || a.set_no - b.set_no)) m.set(s.exercise_id, [...(m.get(s.exercise_id) ?? []), s]);
    return [...m.entries()];
  }, [data, id]);

  if (!data || !ex) return <Skeleton className="h-96 rounded-3xl" />;
  if (!w)
    return (
      <EmptyState text="404" action={<Button asChild variant="outline" size="sm"><Link href="/gym">{t("gym.title")}</Link></Button>} />
    );

  const active = !w.ended_at;
  const all = groups.flatMap(([, s]) => s);
  const doneSets = all.filter((s) => s.done);
  const volume = doneSets.reduce((a, s) => a + setVolume(s), 0);

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-24">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href="/gym">
            <ArrowLeft /> {t("gym.title")}
          </Link>
        </Button>
        <span className="flex-1" />
        <Button
          variant={confirm ? "destructive" : "ghost"}
          size="sm"
          onBlur={() => setConfirm(false)}
          onClick={async () => {
            if (!confirm) return setConfirm(true);
            await deleteWorkout(w.id);
            useRest.getState().stop();
            toast(t("common.deleted"));
            router.push("/gym");
          }}
        >
          <Trash2 /> {confirm ? t("common.confirmDelete") : active ? t("gym.discard") : t("gym.deleteWorkout")}
        </Button>
      </div>

      <Card className="flex flex-wrap items-center gap-4 p-4">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
          <Dumbbell className="size-6" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold">{w.title || t("gym.untitled")}</h1>
          <p className="text-xs text-muted-foreground">
            {format(new Date(w.started_at), "EEEE d MMM, HH:mm", { locale: loc })} · {active ? t("gym.active") : t("gym.workoutDone")}
          </p>
        </div>
        <div className="flex gap-4 text-center text-sm">
          <div>
            <p className="text-lg font-bold"><Elapsed w={w} /></p>
            <p className="text-[11px] text-muted-foreground">{t("gym.duration")}</p>
          </div>
          <div>
            <p className="text-lg font-bold tabular-nums">{doneSets.length}/{all.length}</p>
            <p className="text-[11px] text-muted-foreground">{t("gym.sets")}</p>
          </div>
          <div>
            <p className="text-lg font-bold tabular-nums">{Math.round(volume).toLocaleString()}</p>
            <p className="text-[11px] text-muted-foreground">{t("gym.volume")} (kg)</p>
          </div>
        </div>
      </Card>

      {groups.length === 0 && <EmptyState icon={<Dumbbell />} text={t("gym.emptyWorkout")} />}

      {groups.map(([exId, sets]) => {
        const info = ex.byId.get(exId);
        const prev = lastPerformance(exId, data.sets, data.workouts, w.id);
        return (
          <Card key={exId} className="space-y-2 p-4" data-testid="exercise-block">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">{info?.name ?? t("gym.unknownExercise")}</h2>
                <p className="text-xs text-muted-foreground">
                  {info && t(`gym.muscles.${info.muscle}`)}
                  {prev.length > 0 && ` · ${t("gym.lastTime")}: ${prev.map((p) => `${p.weight_kg}×${p.reps}`).join(", ")}`}
                </p>
              </div>
              <Link href={`/gym/exercises/detail?id=${encodeURIComponent(exId)}`} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted" aria-label={info?.name}>
                <Info className="size-4" />
              </Link>
              <button className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted" aria-label={t("gym.removeExercise")} onClick={() => removeExerciseFromWorkout(w.id, exId)}>
                <Trash2 className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-[2rem_1fr_1fr_2.75rem_2rem] gap-2 px-1 text-center text-[11px] font-medium uppercase text-muted-foreground">
              <span>#</span>
              <span>{t("gym.kg")}</span>
              <span>{t("gym.reps")}</span>
              <span>✓</span>
              <span />
            </div>
            {sets.map((s) => (
              <SetRow key={`${s.id}|${s.weight_kg}|${s.reps}` /* remount when saved values change (also from other devices) */} set={s} active={active} />
            ))}
            <Button variant="ghost" size="sm" className="w-full" onClick={() => addSet(w.id, exId)}>
              <Plus /> {t("gym.addSet")}
            </Button>
          </Card>
        );
      })}

      <Button variant="outline" className="w-full" onClick={() => setPicking(true)}>
        <Plus /> {t("gym.addExercise")}
      </Button>

      <Card className="p-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{t("gym.notes")}</span>
          <Textarea value={notes ?? w.notes ?? ""} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes != null && saveWorkoutNotes(w.id, notes)} />
        </label>
      </Card>

      {active && (
        <Button
          size="lg"
          className="w-full"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              if (notes != null) await saveWorkoutNotes(w.id, notes);
              const r = await finishWorkout(w);
              useRest.getState().stop();
              notifyXp(r.gained);
              toast.success(`${t("gym.workoutDone")} · ${workoutMinutes({ ...w, ended_at: new Date().toISOString() })} ${t("common.min")}`);
              for (const rec of r.records)
                toast(`🏆 ${t("gym.newPr")}: ${ex.byId.get(rec.exercise_id)?.name ?? ""} · ${t(`gym.${rec.type === "est_1rm" ? "e1rm" : rec.type === "max_weight" ? "maxWeight" : rec.type === "max_reps" ? "maxReps" : "maxVolume"}`)} ${rec.value}`, {
                  icon: <Trophy className="size-4 text-amber-500" />,
                });
              router.push("/gym");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Flag /> {t("gym.finish")}
        </Button>
      )}
      {!active && (
        <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
          <Clock className="size-3" /> {workoutMinutes(w)} {t("common.min")}
        </p>
      )}

      <ExercisePicker open={picking} onClose={() => setPicking(false)} onPick={(exId) => addExerciseToWorkout(w.id, exId)} exclude={groups.map(([e]) => e)} />
    </div>
  );
}
