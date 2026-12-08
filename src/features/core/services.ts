import { getDB } from "@/lib/db/db";
import { detId, getCurrentUser, insert, remove, update } from "@/lib/db/repo";
import { toDateKey } from "@/lib/dates";
import { uuidv5 } from "@/lib/uuid";
import type { Activity, Category, CategoryKind, GoalMetric, GoalPeriod, Locale, Profile } from "@/lib/types";
import { awardXp, revokeXp } from "@/features/gamification/lib/xp-service";
import { focusXp } from "@/features/gamification/lib/rules";
import { getXpRules } from "@/features/gamification/lib/profile-rules";
import type { ActiveQuest } from "@/features/gamification/lib/quests";

export const DEFAULT_CATEGORIES: Array<{ kind: CategoryKind; vi: string; en: string; color: string; icon: string }> = [
  { kind: "personal", vi: "Cá nhân", en: "Personal", color: "#8b6cc9", icon: "user" },
  { kind: "work", vi: "Công ty", en: "Work", color: "#5b93d9", icon: "briefcase" },
  { kind: "study", vi: "Học tập", en: "Study", color: "#f0973f", icon: "graduation-cap" },
  { kind: "health", vi: "Sức khỏe", en: "Health", color: "#6baa75", icon: "heart-pulse" },
];

/**
 * First-run setup for the current user: a profile and the four default categories.
 * Ids are deterministic so two devices setting up offline never create duplicates.
 */
export async function ensureBootstrap(locale: Locale) {
  const db = getDB();
  const uid = getCurrentUser();
  const profileId = uid === "local" ? await uuidv5("profile|local") : uid;
  if (!(await db.profiles.get(profileId))) {
    await insert("profiles", {
      id: profileId,
      display_name: null,
      avatar_url: null,
      locale,
      theme: "system",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Ho_Chi_Minh",
      week_start: 1,
      daily_goal_minutes: 60,
      cefr_level: null,
      xp_overrides: {},
    } as never);
  }
  const existing = await db.categories.where("user_id").equals(uid).count();
  if (existing === 0) {
    for (const [i, c] of DEFAULT_CATEGORIES.entries()) {
      const id = await detId(`cat|${c.kind}`);
      if (await db.categories.get(id)) continue;
      await insert("categories", { id, name: locale === "vi" ? c.vi : c.en, color: c.color, icon: c.icon, kind: c.kind, sort_order: i });
    }
  }
}

export async function saveProfile(patch: Partial<Profile>) {
  const p = await getDB().profiles.where("user_id").equals(getCurrentUser()).first();
  if (p) await update("profiles", p.id, patch);
}

export async function addCategory(name: string, color: string) {
  return insert("categories", { name: name.trim(), color, icon: null, kind: "custom", sort_order: Date.now() % 100000 });
}
export async function saveCategory(id: string, patch: Partial<Category>) {
  return update("categories", id, patch);
}
export async function deleteCategory(id: string) {
  return remove("categories", id);
}

export async function logTime(input: { activity: Activity; minutes: number; date?: string; note?: string | null; category_id?: string | null }) {
  const minutes = Math.round(input.minutes);
  if (!(minutes >= 1 && minutes <= 1440)) throw new Error("invalid");
  const row = await insert("time_logs", {
    activity: input.activity,
    category_id: input.category_id ?? null,
    log_date: input.date ?? toDateKey(),
    minutes,
    note: input.note ?? null,
    source_type: null,
    source_id: null,
  });
  const rules = await getXpRules();
  const xp = ["gym", "reading", "english"].includes(row.activity) ? focusXp(minutes, rules.focus_minutes.xp) : 0;
  const gained = xp > 0 ? await awardXp({ type: "focus_minutes", sourceId: row.id, date: row.log_date, xp, dailyCap: rules.focus_minutes.dailyCap }) : 0;
  return { row, gained };
}
export async function deleteTimeLog(id: string, date: string) {
  await remove("time_logs", id);
  await revokeXp("focus_minutes", id, date);
}

export async function addGoal(input: { title: string; period: GoalPeriod; metric: GoalMetric; target: number }) {
  if (!(input.target > 0)) throw new Error("invalid");
  return insert("goals", { ...input, title: input.title.trim() || input.metric });
}
export async function deleteGoal(id: string) {
  return remove("goals", id);
}

export async function saveNote(id: string | null, data: { title: string; content_md: string; is_pinned?: boolean; is_quick?: boolean }) {
  if (id) return update("notes", id, data);
  return insert("notes", { title: data.title.trim(), content_md: data.content_md, folder_id: null, is_pinned: data.is_pinned ?? false, is_quick: data.is_quick ?? false, tags: [] });
}
export async function deleteNote(id: string) {
  return remove("notes", id);
}

export async function claimQuest(q: ActiveQuest) {
  const rules = await getXpRules();
  const type = `quest_${q.period}` as const;
  return awardXp({ type, sourceId: q.code, date: toDateKey(), keyDate: q.periodKey, xp: rules[type].xp, dailyCap: null, meta: { period: q.periodKey, title: q.title.vi } });
}

export async function recordAchievements(codes: string[]) {
  const db = getDB();
  let added = 0;
  for (const code of codes) {
    const id = await detId(`ach|${code}`);
    const ex = await db.user_achievements.get(id);
    if (ex && !ex.deleted_at) continue;
    if (ex) await update("user_achievements", id, { deleted_at: null });
    else await insert("user_achievements", { id, code, achieved_at: new Date().toISOString() });
    added++;
  }
  return added;
}

export async function exportAll() {
  const db = getDB();
  const uid = getCurrentUser();
  const out: Record<string, unknown[]> = {};
  for (const t of ["profiles", "categories", "tasks", "task_occurrences", "time_logs", "habits", "habit_logs", "rest_days", "goals", "xp_events", "user_achievements", "notes", "note_folders", "note_links", "attachments", "books", "reading_sessions", "book_quotes", "book_notes"] as const) {
    out[t] = (await db.table(t).where("user_id").equals(uid).toArray()).filter((r: { deleted_at: string | null }) => !r.deleted_at);
  }
  return { exported_at: new Date().toISOString(), app: "LifeUp", version: 1, data: out };
}
