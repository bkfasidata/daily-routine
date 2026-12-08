import { createEmptyCard, fsrs, Rating, State, type Card, type Grade } from "ts-fsrs";
import { getDB } from "@/lib/db/db";
import { detId, getCurrentUser, insert, remove, update } from "@/lib/db/repo";
import { toDateKey } from "@/lib/dates";
import type { CefrLevel, Flashcard, FlashSource } from "@/lib/types";
import { awardXp } from "@/features/gamification/lib/xp-service";
import { getXpRules } from "@/features/gamification/lib/profile-rules";
import { focusXp } from "@/features/gamification/lib/rules";
import { saveProfile } from "@/features/core/services";
import { WORD_BY_ID } from "../content/vocab";
import type { Exercise } from "../content/types";
import { PASS_SCORE, lessonScore, type Answer, type GradeResult } from "./grade";

// ---------- FSRS ----------
const scheduler = fsrs({ enable_fuzz: true });
const testScheduler = fsrs({ enable_fuzz: false });
let deterministic = false;
/** Tests turn interval fuzzing off so schedules are predictable. */
export function setDeterministicScheduling(v: boolean) {
  deterministic = v;
}

export function toCard(f: Flashcard): Card {
  return {
    due: new Date(f.due),
    stability: f.stability,
    difficulty: f.difficulty,
    elapsed_days: f.elapsed_days,
    scheduled_days: f.scheduled_days,
    learning_steps: f.learning_steps,
    reps: f.reps,
    lapses: f.lapses,
    state: f.state as State,
    last_review: f.last_review ? new Date(f.last_review) : undefined,
  };
}
function fromCard(c: Card) {
  return {
    due: c.due.toISOString(),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state as number,
    last_review: c.last_review ? c.last_review.toISOString() : null,
  };
}

/** What each button would schedule (shown under Again / Hard / Good / Easy). */
export function previewIntervals(f: Flashcard, now = new Date()): Record<1 | 2 | 3 | 4, Date> {
  const p = (deterministic ? testScheduler : scheduler).repeat(toCard(f), now);
  return { 1: p[Rating.Again].card.due, 2: p[Rating.Hard].card.due, 3: p[Rating.Good].card.due, 4: p[Rating.Easy].card.due };
}

export const NEW_CARDS_PER_DAY = 20;

/**
 * Today's queue: due review/learning cards first (most-forgotten first), then up to N new cards.
 * Cards answered "Again" come back within minutes because FSRS sets a short due time.
 */
export function reviewQueue(cards: Flashcard[], now = new Date(), newSeenToday = 0): Flashcard[] {
  const live = cards.filter((c) => !c.deleted_at);
  const due = live
    .filter((c) => c.state !== State.New && new Date(c.due) <= now)
    .sort((a, b) => b.lapses - a.lapses || a.due.localeCompare(b.due));
  const fresh = live
    .filter((c) => c.state === State.New)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(0, Math.max(0, NEW_CARDS_PER_DAY - newSeenToday));
  return [...due, ...fresh];
}

export async function addWordCard(wordId: string, source: FlashSource = "vocab", ref: string | null = null): Promise<Flashcard | null> {
  const w = WORD_BY_ID.get(wordId);
  if (!w) return null;
  const id = await detId(`fc|${wordId}`);
  const db = getDB();
  const existing = await db.flashcards.get(id);
  if (existing && !existing.deleted_at) return existing;
  const empty = fromCard(createEmptyCard(new Date()));
  const row = {
    word_id: w.id,
    front: w.word,
    back: `${w.vi} — ${w.def}`,
    ipa: w.ipaUk,
    example: w.examples[0] ?? null,
    source_type: source,
    source_ref: ref,
    ...empty,
  };
  if (existing) return (await update("flashcards", id, { ...row, deleted_at: null }))!;
  return insert("flashcards", { id, ...row });
}

export async function addCustomCard(front: string, back: string, example: string | null, source: FlashSource = "manual", ref: string | null = null) {
  if (!front.trim()) throw new Error("front");
  return insert("flashcards", {
    word_id: null,
    front: front.trim().slice(0, 300),
    back: back.trim(),
    ipa: null,
    example: example?.trim() || null,
    source_type: source,
    source_ref: ref,
    ...fromCard(createEmptyCard(new Date())),
  });
}
export const deleteCard = (id: string) => remove("flashcards", id);

/** Grade a card with FSRS; 1 XP per card per day (daily cap applies). */
export async function reviewCard(card: Flashcard, rating: Grade, now = new Date()) {
  const s = deterministic ? testScheduler : scheduler;
  const { card: next, log } = s.next(toCard(card), now, rating);
  await update("flashcards", card.id, fromCard(next));
  await insert("flashcard_reviews", {
    flashcard_id: card.id,
    rating,
    state: log.state as number,
    reviewed_at: now.toISOString(),
    elapsed_days: log.elapsed_days,
    scheduled_days: next.scheduled_days,
  });
  const rules = await getXpRules();
  const date = toDateKey(now);
  const gained = await awardXp({ type: "flashcard_review", sourceId: card.id, date, xp: rules.flashcard_review.xp, dailyCap: rules.flashcard_review.dailyCap });
  return { next, gained };
}

/** Minutes of study (lesson or review session) count as English time. */
export async function logEnglishMinutes(minutes: number, note: string, sourceType: string, sourceId: string | null, date = toDateKey()) {
  const m = Math.max(0, Math.min(600, Math.round(minutes)));
  if (m < 1) return 0;
  const log = await insert("time_logs", { activity: "english", category_id: null, log_date: date, minutes: m, note, source_type: sourceType, source_id: sourceId });
  const rules = await getXpRules();
  const xp = focusXp(m, rules.focus_minutes.xp);
  return xp > 0 ? awardXp({ type: "focus_minutes", sourceId: log.id, date, xp, dailyCap: rules.focus_minutes.dailyCap }) : 0;
}

// ---------- lessons ----------
export async function recordAttempt(lessonId: string, ex: Exercise, result: GradeResult, answer: Answer) {
  await insert("en_attempts", {
    lesson_id: lessonId,
    exercise_id: ex.id,
    exercise_type: ex.type,
    correct: result.correct,
    score: Math.round(result.score * 1000) / 10,
    answer: answer as unknown,
  });
  // words practised in a missed exercise go to the flashcard deck
  if (!result.correct) for (const w of ex.words ?? []) await addWordCard(w, "lesson", lessonId);
}

/**
 * Save the lesson result. XP: completing (score ≥ 60%) once per lesson, +5 once for a perfect score.
 * Retrying keeps the best score and never pays again.
 */
export async function finishLesson(lessonId: string, scores: number[], startedAt: Date, now = new Date()) {
  const score = lessonScore(scores);
  const passed = score >= PASS_SCORE;
  const id = await detId(`enp|${lessonId}`);
  const db = getDB();
  const prev = await db.en_progress.get(id);
  const row = {
    lesson_id: lessonId,
    status: (passed || prev?.status === "completed" ? "completed" : "started") as "completed" | "started",
    best_score: Math.max(score, prev && !prev.deleted_at ? prev.best_score : 0),
    last_score: score,
    attempts: (prev && !prev.deleted_at ? prev.attempts : 0) + 1,
    completed_at: prev?.completed_at ?? (passed ? now.toISOString() : null),
  };
  if (prev) await update("en_progress", id, { ...row, deleted_at: null });
  else await insert("en_progress", { id, ...row });

  const rules = await getXpRules();
  const date = toDateKey(now);
  let gained = 0;
  if (passed) gained += await awardXp({ type: "lesson_complete", sourceId: lessonId, date, keyDate: "once", xp: rules.lesson_complete.xp, dailyCap: rules.lesson_complete.dailyCap });
  if (score >= 100) gained += await awardXp({ type: "lesson_perfect", sourceId: lessonId, date, keyDate: "once", xp: rules.lesson_perfect.xp, dailyCap: rules.lesson_perfect.dailyCap });
  gained += await logEnglishMinutes((now.getTime() - startedAt.getTime()) / 60000, lessonId, "en_lesson", null, date);
  return { score, passed, gained };
}

export async function savePlacement(level: CefrLevel, correct: number, total: number, details: unknown) {
  await insert("en_placement_results", { level, correct, total, details, taken_at: new Date().toISOString() });
  await saveProfile({ cefr_level: level });
}

export function currentUserId() {
  return getCurrentUser();
}
