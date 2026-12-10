"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { ArrowLeft, Pencil, Plus, Search, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BentoCard, Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useRows } from "@/lib/hooks/use-data";
import { useDateLocale, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Equipment, Exercise, MuscleGroup, PrType } from "@/lib/types";
import { strengthSeries } from "../lib/gym-logic";
import { deleteExercise, saveExercise } from "../lib/gym-service";
import { EQUIPMENT, MUSCLES } from "../lib/library";
import { exerciseFill, MuscleMap } from "./muscle-map";
import { filterExercises, GymTabs, MuscleFilter, useExercises, useGymData } from "./shared";

function ExerciseForm({ row, onDone }: { row?: Exercise; onDone: (id?: string, deleted?: boolean) => void }) {
  const t = useT();
  const [name, setName] = useState(row?.name ?? "");
  const [muscle, setMuscle] = useState<MuscleGroup>(row?.muscle_group ?? "chest");
  const [secondary, setSecondary] = useState<MuscleGroup[]>(row?.secondary_muscles ?? []);
  const [equipment, setEquipment] = useState<Equipment>(row?.equipment ?? "dumbbell");
  const [image, setImage] = useState(row?.image_url ?? "");
  const [steps, setSteps] = useState(row?.instructions ?? "");
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return setError(t("gym.exerciseName"));
        const saved = await saveExercise(row?.id ?? null, { name, muscle_group: muscle, secondary_muscles: secondary, equipment, image_url: image.trim() || null, instructions: steps.trim() || null });
        toast.success(t("common.saved"));
        onDone(saved?.id);
      }}
    >
      <Field label={t("gym.exerciseName")} error={error}>
        <Input value={name} onChange={(e) => (setName(e.target.value), setError(null))} maxLength={120} autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("gym.muscle")}>
          <Select value={muscle} onChange={(e) => setMuscle(e.target.value as MuscleGroup)}>
            {MUSCLES.map((m) => (
              <option key={m} value={m}>
                {t(`gym.muscles.${m}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("gym.equipment")}>
          <Select value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment)}>
            {EQUIPMENT.map((m) => (
              <option key={m} value={m}>
                {t(`gym.equip.${m}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={t("gym.secondary")} group>
        <div className="flex flex-wrap gap-1.5">
          {MUSCLES.filter((m) => m !== muscle).map((m) => (
            <button
              type="button"
              key={m}
              aria-pressed={secondary.includes(m)}
              onClick={() => setSecondary((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]))}
              className={cn("rounded-full border px-2.5 py-1 text-xs", secondary.includes(m) ? "border-red-400 bg-red-500/10 text-red-600" : "border-border text-muted-foreground")}
            >
              {t(`gym.muscles.${m}`)}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t("gym.imageUrl")}>
        <Input value={image} onChange={(e) => setImage(e.target.value)} type="url" placeholder="https://…" />
      </Field>
      <Field label={`${t("gym.instructions")} (${t("gym.instructionsHint")})`}>
        <Textarea value={steps} onChange={(e) => setSteps(e.target.value)} className="min-h-24" />
      </Field>
      <div className="flex items-center justify-between gap-2">
        {row ? (
          <Button
            type="button"
            variant={confirm ? "destructive" : "ghost"}
            onClick={async () => {
              if (!confirm) return setConfirm(true);
              await deleteExercise(row.id);
              onDone(undefined, true);
            }}
          >
            {confirm ? t("common.confirmDelete") : t("common.delete")}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => onDone()}>
            {t("common.cancel")}
          </Button>
          <Button type="submit">{t("common.save")}</Button>
        </div>
      </div>
    </form>
  );
}

export function ExercisesPage() {
  const t = useT();
  const router = useRouter();
  const ex = useExercises();
  const data = useGymData();
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<MuscleGroup | "">("");
  const [equipment, setEquipment] = useState("");
  const [creating, setCreating] = useState(false);
  if (!ex || !data) return <Skeleton className="h-96 rounded-3xl" />;
  const shown = filterExercises(ex.list, q, muscle, equipment);
  const doneCount = new Map<string, number>();
  for (const s of data.sets) if (s.done) doneCount.set(s.exercise_id, (doneCount.get(s.exercise_id) ?? 0) + 1);
  return (
    <div className="space-y-4">
      <GymTabs />
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("gym.search")} aria-label={t("gym.search")} />
        </div>
        <MuscleFilter value={muscle} onChange={setMuscle} />
        <Select aria-label={t("gym.equipment")} value={equipment} onChange={(e) => setEquipment(e.target.value)} className="w-auto">
          <option value="">{t("gym.allEquipment")}</option>
          {EQUIPMENT.map((m) => (
            <option key={m} value={m}>
              {t(`gym.equip.${m}`)}
            </option>
          ))}
        </Select>
        <Button onClick={() => setCreating(true)}>
          <Plus /> {t("gym.newExercise")}
        </Button>
      </div>
      {shown.length === 0 ? (
        <EmptyState text={t("gym.noResult")} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((e) => (
            <Link key={e.id} href={`/gym/exercises/detail?id=${encodeURIComponent(e.id)}`} data-testid="exercise-card">
              <Card className="h-full p-3 transition hover:-translate-y-0.5 hover:shadow-md">
                <MuscleMap fill={exerciseFill(e.muscle, e.secondary)} className="h-24" />
                <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug">{e.name}</p>
                <p className="text-xs text-muted-foreground">
                  {t(`gym.muscles.${e.muscle}`)} · {t(`gym.equip.${e.equipment}`)}
                </p>
                <div className="mt-1 flex gap-1 text-[10px]">
                  {e.custom && <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-primary">{t("gym.custom")}</span>}
                  {doneCount.get(e.id) ? <span className="rounded-full bg-muted px-1.5 py-0.5">{doneCount.get(e.id)} {t("gym.sets").toLowerCase()}</span> : null}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <Dialog open={creating} onOpenChange={setCreating} title={t("gym.newExercise")}>
        {creating && (
          <ExerciseForm
            onDone={(id) => {
              setCreating(false);
              if (id) router.push(`/gym/exercises/detail?id=${encodeURIComponent(id)}`);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

const PR_LABEL: Record<PrType, "gym.e1rm" | "gym.maxWeight" | "gym.maxReps" | "gym.maxVolume"> = {
  est_1rm: "gym.e1rm",
  max_weight: "gym.maxWeight",
  max_reps: "gym.maxReps",
  max_volume: "gym.maxVolume",
};

export function ExerciseDetail({ id }: { id: string }) {
  const t = useT();
  const loc = useDateLocale();
  const router = useRouter();
  const ex = useExercises();
  const data = useGymData();
  const custom = useRows("exercises");
  const [edit, setEdit] = useState(false);
  const [metric, setMetric] = useState<"e1rm" | "maxWeight" | "volume">("e1rm");
  const series = useMemo(() => (data ? strengthSeries(id, data.sets, data.workouts) : []), [data, id]);
  if (!ex || !data || !custom) return <Skeleton className="h-96 rounded-3xl" />;
  const info = ex.byId.get(id);
  if (!info)
    return <EmptyState text="404" action={<Button asChild variant="outline" size="sm"><Link href="/gym/exercises">{t("gym.library")}</Link></Button>} />;
  const prs = data.prs.filter((p) => p.exercise_id === id);
  const row = custom.find((c) => c.id === id);

  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="sm">
        <Link href="/gym/exercises">
          <ArrowLeft /> {t("gym.library")}
        </Link>
      </Button>
      <div className="grid gap-4 lg:grid-cols-3">
        <BentoCard className="lg:col-span-1">
          {info.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={info.imageUrl} alt={info.name} className="mb-3 max-h-56 w-full rounded-2xl object-contain" />
          ) : null}
          <MuscleMap fill={exerciseFill(info.muscle, info.secondary)} className="h-52" />
          <div className="mt-3 flex items-start gap-2">
            <div className="flex-1">
              <h1 className="text-xl font-bold">{info.name}</h1>
              <p className="text-sm text-muted-foreground">
                {t(`gym.muscles.${info.muscle}`)}
                {info.secondary.length > 0 && ` + ${info.secondary.map((m) => t(`gym.muscles.${m}`)).join(", ")}`} · {t(`gym.equip.${info.equipment}`)}
              </p>
            </div>
            {row && (
              <Button variant="outline" size="icon" aria-label={t("common.edit")} onClick={() => setEdit(true)}>
                <Pencil />
              </Button>
            )}
          </div>
          {info.steps.length > 0 && (
            <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
              {info.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          )}
        </BentoCard>
        <div className="space-y-4 lg:col-span-2">
          <BentoCard title={t("gym.prs")} icon={<Trophy className="text-amber-500" />} delay={0.05}>
            {prs.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("gym.noPrs")}</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(["est_1rm", "max_weight", "max_reps", "max_volume"] as PrType[]).map((type) => {
                  const p = prs.find((x) => x.type === type);
                  return (
                    <div key={type} className="rounded-2xl bg-muted/50 p-3" data-testid={`pr-${type}`}>
                      <p className="text-[11px] text-muted-foreground">{t(PR_LABEL[type])}</p>
                      <p className="text-xl font-bold tabular-nums">
                        {p ? p.value.toLocaleString() : "—"}
                        <span className="text-xs font-normal text-muted-foreground"> {p && type !== "max_reps" ? "kg" : ""}</span>
                      </p>
                      {p && <p className="text-[10px] text-muted-foreground">{format(new Date(`${p.achieved_at}T00:00`), "d/M/yyyy")}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </BentoCard>
          <BentoCard
            title={t("gym.strength")}
            delay={0.1}
            action={
              <Select aria-label={t("gym.strength")} value={metric} onChange={(e) => setMetric(e.target.value as typeof metric)} className="h-8 w-auto text-xs">
                <option value="e1rm">{t("gym.e1rm")}</option>
                <option value="maxWeight">{t("gym.maxWeight")}</option>
                <option value="volume">{t("gym.volume")}</option>
              </Select>
            }
          >
            {series.length === 0 ? (
              <EmptyState text={t("gym.noWorkouts")} />
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series.map((d) => ({ ...d, label: format(new Date(`${d.date}T00:00`), "d/M", { locale: loc }) }))} margin={{ left: -16, right: 8, top: 8 }}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="var(--muted-foreground)" />
                    <YAxis tickLine={false} axisLine={false} fontSize={11} stroke="var(--muted-foreground)" domain={["auto", "auto"]} />
                    <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} formatter={(v) => [`${v} kg`, ""]} />
                    <Line type="monotone" dataKey={metric} stroke="#ef4444" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="mt-2 text-[11px] text-muted-foreground">{t("gym.epleyHint")}</p>
          </BentoCard>
        </div>
      </div>
      <Dialog open={edit} onOpenChange={setEdit} title={t("common.edit")}>
        {edit && row && (
          <ExerciseForm
            row={row}
            onDone={(_id, deleted) => {
              setEdit(false);
              if (deleted) router.push("/gym/exercises");
            }}
          />
        )}
      </Dialog>
    </div>
  );
}
