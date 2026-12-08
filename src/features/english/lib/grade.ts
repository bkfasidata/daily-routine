import type { Exercise } from "../content/types";

export interface GradeResult {
  correct: boolean;
  /** 0..1 */
  score: number;
  /** correct answer to show after checking */
  expected: string;
}

/** Lowercase, unify apostrophes, drop punctuation and extra spaces. Keeps Vietnamese letters. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”"]/g, "")
    .replace(/[.,!?;:()[\]{}…–—-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
}
const CONTRACTIONS: [RegExp, string][] = [
  [/\bdon't\b/g, "do not"], [/\bdoesn't\b/g, "does not"], [/\bdidn't\b/g, "did not"], [/\bcan't\b/g, "cannot"], [/\bcan not\b/g, "cannot"],
  [/\bwon't\b/g, "will not"], [/\bisn't\b/g, "is not"], [/\baren't\b/g, "are not"], [/\bwasn't\b/g, "was not"], [/\bweren't\b/g, "were not"],
  [/\bi'm\b/g, "i am"], [/\bwe're\b/g, "we are"], [/\bthey're\b/g, "they are"], [/\byou're\b/g, "you are"], [/\bit's\b/g, "it is"],
  [/\bthat's\b/g, "that is"], [/\bi'll\b/g, "i will"], [/\bwe'll\b/g, "we will"], [/\blet's\b/g, "let us"], [/\bi've\b/g, "i have"], [/\bwe've\b/g, "we have"],
];
export function expand(s: string): string {
  let out = normalize(s);
  for (const [re, rep] of CONTRACTIONS) out = out.replace(re, rep);
  return out;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** 0..1 similarity of two sentences (character edit distance after normalising). */
export function similarity(a: string, b: string): number {
  const x = expand(a);
  const y = expand(b);
  if (!x && !y) return 1;
  return 1 - levenshtein(x, y) / Math.max(x.length, y.length);
}

function bestOf(answer: string, accepted: string[], lenientAccents: boolean) {
  let best = 0;
  for (const acc of accepted) {
    let s = similarity(answer, acc);
    if (lenientAccents) s = Math.max(s, similarity(stripAccents(answer), stripAccents(acc)) - 0.05);
    best = Math.max(best, s);
  }
  return best;
}

export function wordCount(s: string) {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

export type Answer = number | number[] | string | string[] | Record<string, string> | null;

export const THRESHOLD = { translate: 0.8, dictation: 0.9, speech: 0.75 } as const;

/** Check one answer. Pure: the same input always gives the same result. */
export function grade(ex: Exercise, answer: Answer): GradeResult {
  switch (ex.type) {
    case "multiple_choice":
    case "grammar_context":
    case "dialogue": {
      const ok = answer === ex.answer;
      return { correct: ok, score: ok ? 1 : 0, expected: ex.options[ex.answer] };
    }
    case "fill_blank": {
      const a = expand(String(answer ?? ""));
      const ok = ex.answers.some((x) => expand(x) === a);
      return { correct: ok, score: ok ? 1 : 0, expected: ex.answers[0] };
    }
    case "reorder": {
      const got = Array.isArray(answer) ? (answer as string[]).join(" ") : String(answer ?? "");
      const ok = normalize(got) === normalize(ex.answer);
      return { correct: ok, score: ok ? 1 : 0, expected: ex.answer };
    }
    case "match_pairs": {
      const map = (answer ?? {}) as Record<string, string>;
      const right = ex.pairs.filter(([l, r]) => map[l] === r).length;
      return { correct: right === ex.pairs.length, score: right / ex.pairs.length, expected: ex.pairs.map(([l, r]) => `${l} = ${r}`).join("; ") };
    }
    case "translate_en_vi":
    case "translate_vi_en": {
      const s = bestOf(String(answer ?? ""), ex.answers, ex.type === "translate_en_vi");
      return { correct: s >= THRESHOLD.translate, score: Math.max(0, Math.min(1, s)), expected: ex.answers[0] };
    }
    case "dictation": {
      const s = similarity(String(answer ?? ""), ex.text);
      return { correct: s >= THRESHOLD.dictation, score: Math.max(0, s), expected: ex.text };
    }
    case "pronunciation":
    case "shadowing": {
      const s = similarity(String(answer ?? ""), ex.text);
      return { correct: s >= THRESHOLD.speech, score: Math.max(0, s), expected: ex.text };
    }
    case "reading": {
      const arr = Array.isArray(answer) ? (answer as number[]) : [];
      const right = ex.questions.filter((q, i) => arr[i] === q.answer).length;
      return { correct: right === ex.questions.length, score: right / ex.questions.length, expected: ex.questions.map((q) => q.options[q.answer]).join(" · ") };
    }
    case "error_find": {
      const ok = answer === ex.errorIndex;
      const tokens = ex.sentence.split(/\s+/);
      return { correct: ok, score: ok ? 1 : 0, expected: `${tokens[ex.errorIndex]} → ${ex.correction}` };
    }
    case "writing": {
      const text = String(answer ?? "");
      const words = wordCount(text);
      const lower = expand(text);
      const used = ex.keywords.filter((k) => lower.includes(expand(k))).length;
      const lengthPart = Math.min(1, words / ex.minWords);
      const kwPart = ex.keywords.length ? used / ex.keywords.length : 1;
      const score = 0.5 * lengthPart + 0.5 * kwPart;
      return { correct: words >= ex.minWords && used >= Math.ceil(ex.keywords.length / 2), score, expected: ex.model };
    }
  }
}

/** Lesson score in % from per-exercise scores. */
export function lessonScore(scores: number[]): number {
  if (!scores.length) return 0;
  return Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 1000) / 10;
}
export const PASS_SCORE = 60;

/** Deterministic shuffle (seeded) so a reorder/match exercise looks the same after a re-render. */
export function seededShuffle<T>(arr: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    const j = Math.abs(h) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  // never show the answer already in order
  if (out.length > 1 && out.every((x, i) => x === arr[i])) out.push(out.shift()!);
  return out;
}
