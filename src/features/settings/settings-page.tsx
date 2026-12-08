"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Cloud, Download, LogIn, LogOut, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { COLOR_CHOICES } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/states";
import { useProfile, useRows } from "@/lib/hooks/use-data";
import { useT, type MessageKey } from "@/lib/i18n";
import { usePrefs, useSession } from "@/lib/stores";
import { downloadJson, cn } from "@/lib/utils";
import { getEngine, signOut } from "@/lib/session";
import { addCategory, deleteCategory, exportAll, saveCategory, saveProfile } from "@/features/core/services";
import { DEFAULT_XP_RULES, type XpEventType } from "@/features/gamification/lib/rules";

const RULE_LABEL: Record<XpEventType, MessageKey> = {
  task_done: "quick.task",
  habit_checkin: "habit.check",
  habit_all_done: "dash.habitsToday",
  focus_minutes: "time.log",
  quest_daily: "ach.daily",
  quest_weekly: "ach.weekly",
  quest_monthly: "ach.monthly",
  book_finished: "reading.finished",
  workout_done: "gym.workoutDone",
  personal_record: "gym.newPr",
  lesson_complete: "en.xpLesson",
  lesson_perfect: "en.xpPerfect",
  flashcard_review: "en.xpReview",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <h2 className="mb-4 text-sm font-semibold">{title}</h2>
      {children}
    </Card>
  );
}

export function SettingsPage() {
  const t = useT();
  const router = useRouter();
  const profile = useProfile();
  const categories = useRows("categories");
  const { locale, setLocale, theme, setTheme } = usePrefs();
  const { mode, email, syncStatus } = useSession();
  const [name, setName] = useState<string | null>(null);
  const [newCat, setNewCat] = useState("");
  const [newColor, setNewColor] = useState(COLOR_CHOICES[2]);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission));
  const [confirmCat, setConfirmCat] = useState<string | null>(null);


  if (!profile || !categories) return <Skeleton className="h-96 rounded-3xl" />;
  const overrides = profile.xp_overrides ?? {};

  return (
    <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2">
      <Section title={t("settings.profile")}>
        <div className="space-y-3">
          <Field label={t("settings.displayName")}>
            <div className="flex gap-2">
              <Input value={name ?? profile.display_name ?? ""} onChange={(e) => setName(e.target.value)} maxLength={60} />
              <Button variant="outline" onClick={async () => (await saveProfile({ display_name: (name ?? profile.display_name ?? "").trim() || null }), toast.success(t("common.saved")))}>
                {t("common.save")}
              </Button>
            </div>
          </Field>
          <Field label={t("settings.language")}>
            <Select
              value={locale}
              onChange={(e) => {
                const l = e.target.value as "vi" | "en";
                setLocale(l);
                void saveProfile({ locale: l });
              }}
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </Select>
          </Field>
          <Field label={t("settings.theme")}>
            <div className="grid grid-cols-3 gap-2">
              {(["light", "dark", "system"] as const).map((th) => (
                <button key={th} onClick={() => (setTheme(th), void saveProfile({ theme: th }))} className={cn("h-10 rounded-xl border text-sm", theme === th ? "border-transparent bg-primary text-primary-foreground" : "border-border hover:bg-muted")}>
                  {t(`settings.${th}`)}
                </button>
              ))}
            </div>
          </Field>
          <Field label={t("settings.weekStart")}>
            <Select value={profile.week_start} onChange={(e) => saveProfile({ week_start: Number(e.target.value) })}>
              <option value={1}>{t("settings.monday")}</option>
              <option value={0}>{t("settings.sunday")}</option>
            </Select>
          </Field>
        </div>
      </Section>

      <Section title={t("settings.account")}>
        <div className="space-y-3 text-sm">
          {mode === "cloud" ? (
            <>
              <p className="flex items-center gap-2">
                <Cloud className="size-4 text-emerald-500" /> {t("settings.signedInAs")} <b className="truncate">{email}</b>
              </p>
              <p className="text-muted-foreground">{t(`sync.${syncStatus}`)}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => getEngine()?.schedule(0)}>
                  <RefreshCw /> {t("settings.syncNow")}
                </Button>
                <Button variant="outline" onClick={async () => (await signOut(), router.replace("/login"))}>
                  <LogOut /> {t("settings.signOut")}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-muted-foreground">{t("settings.localMode")}</p>
              <Button onClick={async () => (await signOut(), router.replace("/login"))}>
                <LogIn /> {t("settings.signIn")}
              </Button>
            </>
          )}
          <hr className="border-border" />
          <Button variant="outline" onClick={async () => downloadJson(`lifeup-export-${new Date().toISOString().slice(0, 10)}.json`, await exportAll())}>
            <Download /> {t("settings.export")}
          </Button>
          <hr className="border-border" />
          <p className="font-medium">{t("settings.notifications")}</p>
          {perm === "granted" ? (
            <p className="text-emerald-600">✓ {t("settings.notifOn")}</p>
          ) : perm === "denied" || perm === "unsupported" ? (
            <p className="text-muted-foreground">{t("settings.notifDenied")}</p>
          ) : (
            <Button variant="outline" onClick={async () => setPerm(await Notification.requestPermission())}>
              <Bell /> {t("settings.enableNotif")}
            </Button>
          )}
        </div>
      </Section>

      <Section title={t("settings.categories")}>
        <ul className="space-y-2">
          {[...categories]
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                <input type="color" aria-label={t("common.color")} value={c.color} onChange={(e) => saveCategory(c.id, { color: e.target.value })} className="size-9 shrink-0 cursor-pointer rounded-lg border border-border bg-transparent p-1" />
                <Input defaultValue={c.name} onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && saveCategory(c.id, { name: e.target.value.trim() })} />
                <Button
                  variant={confirmCat === c.id ? "destructive" : "ghost"}
                  size="icon"
                  aria-label={t("common.delete")}
                  onClick={async () => {
                    if (confirmCat !== c.id) return setConfirmCat(c.id);
                    await deleteCategory(c.id);
                    setConfirmCat(null);
                  }}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
        </ul>
        <form
          className="mt-3 flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newCat.trim()) return;
            await addCategory(newCat, newColor);
            setNewCat("");
          }}
        >
          <input type="color" aria-label={t("common.color")} value={newColor} onChange={(e) => setNewColor(e.target.value)} className="size-10 shrink-0 cursor-pointer rounded-lg border border-border bg-transparent p-1" />
          <Input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder={t("settings.addCategory")} maxLength={40} />
          <Button type="submit" variant="outline" size="icon" aria-label={t("settings.addCategory")}>
            <Plus />
          </Button>
        </form>
      </Section>

      <Section title={t("settings.xpRules")}>
        <p className="mb-3 text-xs text-muted-foreground">{t("settings.xpRulesHint")}</p>
        <div className="space-y-2">
          {(Object.keys(DEFAULT_XP_RULES) as XpEventType[]).map((k) => (
            <label key={k} className="flex items-center justify-between gap-3 text-sm">
              <span>
                {t(RULE_LABEL[k])}
                {k === "task_done" && <span className="text-xs text-muted-foreground"> (×{t("task.priority")})</span>}
                {k === "focus_minutes" && <span className="text-xs text-muted-foreground"> / 10 {t("common.min")}</span>}
              </span>
              <Input
                type="number"
                min={0}
                max={1000}
                className="w-24 text-right"
                defaultValue={overrides[k] ?? DEFAULT_XP_RULES[k].xp}
                onBlur={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v >= 0 && v <= 1000) void saveProfile({ xp_overrides: { ...overrides, [k]: Math.round(v) } });
                }}
              />
            </label>
          ))}
        </div>
      </Section>
    </div>
  );
}
