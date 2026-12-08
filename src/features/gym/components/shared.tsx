"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { useRows } from "@/lib/hooks/use-data";
import { useT } from "@/lib/i18n";
import { usePrefs } from "@/lib/stores";
import { cn } from "@/lib/utils";
import type { MuscleGroup } from "@/lib/types";
import { normalizeText } from "@/features/notes/lib/notes-service";
import { allExercises, MUSCLES, type ExerciseInfo } from "../lib/library";

/** Built-in + custom exercises in the current language. */
export function useExercises() {
  const custom = useRows("exercises");
  const locale = usePrefs((s) => s.locale);
  return useMemo(() => {
    if (!custom) return null;
    const list = allExercises(custom, locale);
    return { list, byId: new Map(list.map((e) => [e.id, e])) };
  }, [custom, locale]);
}

export function useGymData() {
  const workouts = useRows("workouts");
  const sets = useRows("workout_sets");
  const plans = useRows("workout_templates");
  const items = useRows("template_exercises");
  const prs = useRows("personal_records");
  if (!workouts || !sets || !plans || !items || !prs) return null;
  return { workouts, sets, plans, items, prs };
}

export function exerciseName(byId: Map<string, ExerciseInfo> | undefined, id: string, fallback: string) {
  return byId?.get(id)?.name ?? fallback;
}

const TABS = [
  { href: "/gym", key: "gym.overview" },
  { href: "/gym/plans", key: "gym.plans" },
  { href: "/gym/exercises", key: "gym.library" },
] as const;

export function GymTabs() {
  const t = useT();
  const path = usePathname();
  const active = (href: string) => (href === "/gym" ? path === "/gym" : path.startsWith(href));
  return (
    <nav className="flex gap-1 overflow-x-auto rounded-xl bg-muted p-1" aria-label={t("gym.title")}>
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={active(tab.href) ? "page" : undefined}
          className={cn("shrink-0 rounded-lg px-3 py-1.5 text-sm", active(tab.href) ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}
        >
          {t(tab.key)}
        </Link>
      ))}
    </nav>
  );
}

export function MuscleFilter({ value, onChange }: { value: MuscleGroup | ""; onChange: (m: MuscleGroup | "") => void }) {
  const t = useT();
  return (
    <Select aria-label={t("gym.muscle")} value={value} onChange={(e) => onChange(e.target.value as MuscleGroup | "")} className="w-auto">
      <option value="">{t("gym.allMuscles")}</option>
      {MUSCLES.map((m) => (
        <option key={m} value={m}>
          {t(`gym.muscles.${m}`)}
        </option>
      ))}
    </Select>
  );
}

export function filterExercises(list: ExerciseInfo[], q: string, muscle: MuscleGroup | "", equipment = "") {
  const terms = normalizeText(q).split(/\s+/).filter(Boolean);
  return list.filter(
    (e) =>
      (!muscle || e.muscle === muscle || e.secondary.includes(muscle)) &&
      (!equipment || e.equipment === equipment) &&
      terms.every((x) => normalizeText(`${e.name} ${e.id}`).includes(x)),
  );
}

/** Searchable list to pick an exercise (workout logger and plan editor). */
export function ExercisePicker({ open, onClose, onPick, exclude = [] }: { open: boolean; onClose: () => void; onPick: (id: string) => void; exclude?: string[] }) {
  const t = useT();
  const ex = useExercises();
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<MuscleGroup | "">("");
  const shown = ex ? filterExercises(ex.list, q, muscle).filter((e) => !exclude.includes(e.id)) : [];
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={t("gym.addExercise")}>
      <div className="space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("gym.search")} aria-label={t("gym.search")} autoFocus />
          </div>
          <MuscleFilter value={muscle} onChange={setMuscle} />
        </div>
        <ul className="max-h-[55dvh] space-y-0.5 overflow-y-auto">
          {shown.length === 0 && <li className="p-3 text-sm text-muted-foreground">{t("gym.noResult")}</li>}
          {shown.map((e) => (
            <li key={e.id}>
              <button
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-muted"
                onClick={() => {
                  onPick(e.id);
                  setQ("");
                  onClose();
                }}
              >
                <span className="flex-1 text-sm font-medium">{e.name}</span>
                <span className="text-xs text-muted-foreground">
                  {t(`gym.muscles.${e.muscle}`)} · {t(`gym.equip.${e.equipment}`)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
