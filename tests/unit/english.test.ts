import { beforeEach, describe, expect, it } from "vitest";
import { LifeUpDB, getDB, setDB } from "@/lib/db/db";
import { setCurrentUser } from "@/lib/db/repo";
import type { Exercise } from "@/features/english/content/types";
import { EXERCISE_TYPES } from "@/features/english/content/types";
import { ALL_LESSONS, COURSE } from "@/features/english/content/course";
import { WORDS, WORD_BY_ID, TOPICS } from "@/features/english/content/vocab";
import { PLACEMENT } from "@/features/english/content/placement";
import { grade, lessonScore, seededShuffle, similarity } from "@/features/english/lib/grade";
import { answerPlacement, nextItem, placementResult, startPlacement, PLACEMENT_LENGTH } from "@/features/english/lib/placement";
import { addWordCard, finishLesson, recordAttempt, reviewCard, reviewQueue, setDeterministicScheduling } from "@/features/english/lib/english-service";
import { wordsLearnedIn } from "@/features/english/lib/stats";

const ex = <T extends Exercise["type"]>(e: Extract<Exercise, { type: T }>) => e;

describe("grading every exercise type", () => {
  it("choice types", () => {
    const mc = ex<"multiple_choice">({ id: "a", type: "multiple_choice", prompt: "", options: ["x", "y"], answer: 1, explain: "" });
    expect(grade(mc, 1)).toMatchObject({ correct: true, score: 1 });
    expect(grade(mc, 0)).toMatchObject({ correct: false, expected: "y" });
    const dlg = ex<"dialogue">({ id: "b", type: "dialogue", turns: [], options: ["a", "b"], answer: 0, explain: "" });
    expect(grade(dlg, 0).correct).toBe(true);
    const gc = ex<"grammar_context">({ id: "c", type: "grammar_context", context: "", prompt: "", options: ["a", "b"], answer: 1, explain: "" });
    expect(grade(gc, 0).correct).toBe(false);
  });

  it("fill in the blank accepts contractions and case/punctuation differences", () => {
    const fb = ex<"fill_blank">({ id: "f", type: "fill_blank", sentence: "", answers: ["don't drink"], explain: "" });
    expect(grade(fb, "Do not drink").correct).toBe(true);
    expect(grade(fb, "don’t drink.").correct).toBe(true);
    expect(grade(fb, "not drink").correct).toBe(false);
  });

  it("reorder and match pairs", () => {
    const ro = ex<"reorder">({ id: "r", type: "reorder", answer: "She always checks the sensors", explain: "" });
    expect(grade(ro, ["She", "always", "checks", "the", "sensors"]).correct).toBe(true);
    expect(grade(ro, ["She", "checks", "always", "the", "sensors"]).correct).toBe(false);
    const mp = ex<"match_pairs">({ id: "m", type: "match_pairs", pairs: [["a", "1"], ["b", "2"]], explain: "" });
    expect(grade(mp, { a: "1", b: "2" })).toMatchObject({ correct: true, score: 1 });
    expect(grade(mp, { a: "1", b: "1" })).toMatchObject({ correct: false, score: 0.5 });
  });

  it("translations tolerate small typos and missing Vietnamese accents", () => {
    const vi = ex<"translate_en_vi">({ id: "t", type: "translate_en_vi", source: "", answers: ["Tuần này tôi có hạn chót gấp"], explain: "" });
    expect(grade(vi, "Tuần này tôi có hạn chót gấp.").correct).toBe(true);
    expect(grade(vi, "tuan nay toi co han chot gap").correct).toBe(true);
    expect(grade(vi, "Tôi thích ăn phở").correct).toBe(false);
    const en = ex<"translate_vi_en">({ id: "u", type: "translate_vi_en", source: "", answers: ["This device is very reliable"], explain: "" });
    expect(grade(en, "this device is very reliabel").correct).toBe(true);
    expect(grade(en, "The machine is broken").correct).toBe(false);
  });

  it("dictation is strict, speech is more forgiving", () => {
    const d = ex<"dictation">({ id: "d", type: "dictation", text: "The meeting starts at ten on Monday.", explain: "" });
    expect(grade(d, "the meeting starts at ten on monday").correct).toBe(true);
    expect(grade(d, "the meeting start at ten monday").correct).toBe(false);
    const p = ex<"pronunciation">({ id: "p", type: "pronunciation", text: "I usually commute to work by motorbike.", explain: "" });
    expect(grade(p, "I usually compute to work by motorbike").correct).toBe(true);
    expect(grade(p, "hello").correct).toBe(false);
    const s = ex<"shadowing">({ id: "s", type: "shadowing", text: "I start at eight", explain: "" });
    expect(grade(s, "i start at eight").score).toBe(1);
  });

  it("reading, error finding and writing", () => {
    const r = ex<"reading">({ id: "r", type: "reading", passage: "", questions: [{ q: "", options: ["a", "b"], answer: 1 }, { q: "", options: ["a", "b"], answer: 0 }], explain: "" });
    expect(grade(r, [1, 0])).toMatchObject({ correct: true, score: 1 });
    expect(grade(r, [1, 1])).toMatchObject({ correct: false, score: 0.5 });
    const e = ex<"error_find">({ id: "e", type: "error_find", sentence: "He don't like it", errorIndex: 1, correction: "doesn't", explain: "" });
    expect(grade(e, 1)).toMatchObject({ correct: true, expected: "don't → doesn't" });
    const w = ex<"writing">({ id: "w", type: "writing", task: "", minWords: 10, keywords: ["start", "finish"], model: "", explain: "" });
    expect(grade(w, "I start work at eight and I finish at five every day.").correct).toBe(true);
    expect(grade(w, "Short text.").correct).toBe(false);
    expect(grade(w, "one two three four five six seven eight nine ten").correct).toBe(false); // no keywords
  });

  it("lesson score and stable shuffles", () => {
    expect(lessonScore([1, 0.5, 1, 0])).toBe(62.5);
    expect(seededShuffle(["a", "b", "c", "d"], "x")).toEqual(seededShuffle(["a", "b", "c", "d"], "x"));
    expect(seededShuffle(["a", "b"], "y")).not.toEqual(["a", "b"]);
    expect(similarity("I'm here", "I am here")).toBe(1);
  });
});

describe("course content", () => {
  it("covers all 14 exercise types and every lesson's exercises grade their own answer as correct", () => {
    const seen = new Set(ALL_LESSONS.flatMap((l) => l.exercises.map((e) => e.type)));
    expect([...seen].sort()).toEqual([...EXERCISE_TYPES].sort());
    expect(COURSE.map((l) => l.id)).toEqual(["B1", "B2", "C1", "C2"]);
    const ids = ALL_LESSONS.flatMap((l) => l.exercises.map((e) => e.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of ALL_LESSONS)
      for (const e of l.exercises) {
        const ans =
          e.type === "multiple_choice" || e.type === "grammar_context" || e.type === "dialogue" ? e.answer
          : e.type === "fill_blank" ? e.answers[0]
          : e.type === "reorder" ? e.answer.split(" ")
          : e.type === "match_pairs" ? Object.fromEntries(e.pairs)
          : e.type === "translate_en_vi" || e.type === "translate_vi_en" ? e.answers[0]
          : e.type === "reading" ? e.questions.map((q) => q.answer)
          : e.type === "error_find" ? e.errorIndex
          : e.type === "writing" ? e.model
          : e.text;
        expect(grade(e, ans).correct, e.id).toBe(true);
        for (const w of e.words ?? []) expect(WORD_BY_ID.has(w), `${e.id} → ${w}`).toBe(true);
        if (e.type === "error_find") expect(e.errorIndex).toBeLessThan(e.sentence.split(/\s+/).length);
      }
  });
  it("vocabulary has 11 topics with unique ids and full fields", () => {
    expect(TOPICS).toHaveLength(11);
    expect(new Set(WORDS.map((w) => w.id)).size).toBe(WORDS.length);
    for (const t of TOPICS) expect(WORDS.filter((w) => w.topic === t.id).length).toBeGreaterThanOrEqual(6);
    for (const w of WORDS) expect(w.ipaUk.startsWith("/") && w.ipaUs.startsWith("/") && w.examples.length >= 1 && w.vi && w.def).toBeTruthy();
  });
});

describe("adaptive placement", () => {
  const run = (answerRight: (lvl: string) => boolean) => {
    let s = startPlacement();
    for (let i = 0; i < PLACEMENT_LENGTH; i++) {
      const item = nextItem(s, PLACEMENT)!;
      expect(item).toBeTruthy();
      s = answerPlacement(s, item, answerRight(item.level) ? item.answer : (item.answer + 1) % item.options.length);
    }
    expect(nextItem(s, PLACEMENT)).toBeNull();
    return placementResult(s);
  };
  it("places a strong learner at C2 and a beginner at B1", () => {
    expect(run(() => true).level).toBe("C2");
    expect(run(() => false).level).toBe("B1");
  });
  it("places someone who knows B1–B2 but not C1 at B2", () => {
    expect(run((l) => l === "B1" || l === "B2").level).toBe("B2");
  });
  it("never repeats an item", () => {
    let s = startPlacement();
    const seen = new Set<string>();
    for (let i = 0; i < PLACEMENT_LENGTH; i++) {
      const item = nextItem(s, PLACEMENT)!;
      expect(seen.has(item.id)).toBe(false);
      seen.add(item.id);
      s = answerPlacement(s, item, item.answer);
    }
  });
});

describe("FSRS flashcards and lesson XP", () => {
  let n = 0;
  beforeEach(() => {
    setDB(new LifeUpDB(`en-${++n}`));
    setCurrentUser("u1");
    setDeterministicScheduling(true);
  });
  const xp = async (type: string) => (await getDB().xp_events.toArray()).filter((e) => !e.deleted_at && e.event_type === type).reduce((s, e) => s + e.xp, 0);

  it("schedules with FSRS: Again comes back soon, Good/Easy push the due date out", async () => {
    const card = (await addWordCard("deadline"))!;
    expect(await addWordCard("deadline")).toMatchObject({ id: card.id }); // no duplicates
    const now = new Date("2026-12-08T09:00:00Z");
    expect(reviewQueue([card], now).map((c) => c.id)).toEqual([card.id]); // new card is in today's queue

    const again = await reviewCard(card, 1, now);
    expect(again.next.due.getTime() - now.getTime()).toBeLessThan(15 * 60_000);
    expect(again.gained).toBe(1);
    const c2 = (await getDB().flashcards.get(card.id))!;
    const good = await reviewCard(c2, 3, new Date(now.getTime() + 10 * 60_000));
    expect(good.gained).toBe(0); // 1 XP per card per day
    const c3 = (await getDB().flashcards.get(card.id))!;
    const easy = await reviewCard(c3, 4, new Date("2026-12-09T09:00:00Z"));
    expect(easy.next.due.getTime()).toBeGreaterThan(new Date("2026-12-11T00:00:00Z").getTime());
    expect((await getDB().flashcard_reviews.toArray()).length).toBe(3);
    expect(wordsLearnedIn(await getDB().flashcard_reviews.toArray(), "2026-12-08", "2026-12-08")).toBe(1);
  });

  it("forgotten cards are reviewed first", () => {
    const base = { user_id: "u1", deleted_at: null, word_id: null, front: "x", back: "", ipa: null, example: null, source_type: "manual" as const, source_ref: null, stability: 1, difficulty: 5, elapsed_days: 0, scheduled_days: 1, learning_steps: 0, reps: 3, state: 2, last_review: null };
    const a = { ...base, id: "a", created_at: "1", updated_at: "1", due: "2026-12-07T00:00:00Z", lapses: 0 };
    const b = { ...base, id: "b", created_at: "1", updated_at: "1", due: "2026-12-08T00:00:00Z", lapses: 3 };
    const c = { ...base, id: "c", created_at: "1", updated_at: "1", due: "2026-12-30T00:00:00Z", lapses: 9 };
    expect(reviewQueue([a, b, c], new Date("2026-12-08T12:00:00Z")).map((x) => x.id)).toEqual(["b", "a"]);
  });

  it("lesson XP once, perfect bonus once, mistakes become flashcards", async () => {
    const lesson = ALL_LESSONS[0];
    const exMissed = lesson.exercises[0];
    await recordAttempt(lesson.id, exMissed, { correct: false, score: 0, expected: "" }, 0);
    expect((await getDB().flashcards.toArray()).map((c) => c.word_id).sort()).toEqual([...(exMissed.words ?? [])].sort());

    const start = new Date(Date.now() - 12 * 60_000);
    const fail = await finishLesson(lesson.id, [0, 0, 1, 0, 0, 0, 0], start);
    expect(fail.passed).toBe(false);
    expect(await xp("lesson_complete")).toBe(0);
    const pass = await finishLesson(lesson.id, [1, 1, 1, 1, 1, 0.5, 1], start);
    expect(pass.passed).toBe(true);
    expect(await xp("lesson_complete")).toBe(20);
    await finishLesson(lesson.id, [1, 1, 1, 1, 1, 1, 1], start);
    await finishLesson(lesson.id, [1, 1, 1, 1, 1, 1, 1], start);
    expect(await xp("lesson_complete")).toBe(20);
    expect(await xp("lesson_perfect")).toBe(5);
    const prog = (await getDB().en_progress.toArray())[0];
    expect(prog).toMatchObject({ status: "completed", best_score: 100, attempts: 4 });
    expect((await getDB().time_logs.toArray()).filter((l) => l.activity === "english").length).toBe(4);
  });
});
