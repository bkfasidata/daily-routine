import type { CefrLevel } from "@/lib/types";

// LifeUp's own English course format. Content lives in this folder and is versioned with the app.

export type TopicId =
  | "daily_life"
  | "work_office"
  | "travel"
  | "technology"
  | "engineering"
  | "robotics"
  | "business"
  | "health"
  | "environment"
  | "media_culture"
  | "academic";

export interface Word {
  id: string;
  word: string;
  ipaUk: string;
  ipaUs: string;
  pos: "noun" | "verb" | "adjective" | "adverb" | "phrase";
  vi: string;
  def: string;
  examples: string[];
  collocations: string[];
  synonyms: string[];
  antonyms: string[];
  family: string[];
  cefr: CefrLevel | "A2";
  topic: TopicId;
  /** small visual cue shown with the word */
  emoji: string;
}

interface ExBase {
  id: string;
  /** Vietnamese explanation shown after answering */
  explain: string;
  /** one more English example shown after answering */
  more?: string;
  /** vocabulary ids practised here; mistakes add them to flashcards */
  words?: string[];
}

export type Exercise =
  | (ExBase & { type: "multiple_choice"; prompt: string; options: string[]; answer: number })
  | (ExBase & { type: "fill_blank"; sentence: string; answers: string[]; hint?: string })
  | (ExBase & { type: "match_pairs"; pairs: [string, string][] })
  | (ExBase & { type: "reorder"; answer: string })
  | (ExBase & { type: "translate_en_vi"; source: string; answers: string[] })
  | (ExBase & { type: "translate_vi_en"; source: string; answers: string[] })
  | (ExBase & { type: "dictation"; text: string })
  | (ExBase & { type: "pronunciation"; text: string })
  | (ExBase & { type: "reading"; passage: string; questions: { q: string; options: string[]; answer: number }[] })
  | (ExBase & { type: "grammar_context"; context: string; prompt: string; options: string[]; answer: number })
  | (ExBase & { type: "error_find"; sentence: string; errorIndex: number; correction: string })
  | (ExBase & { type: "writing"; task: string; minWords: number; keywords: string[]; model: string })
  | (ExBase & { type: "dialogue"; turns: { who: string; text: string }[]; options: string[]; answer: number })
  | (ExBase & { type: "shadowing"; text: string });

export type ExerciseType = Exercise["type"];
export const EXERCISE_TYPES: ExerciseType[] = [
  "multiple_choice",
  "fill_blank",
  "match_pairs",
  "reorder",
  "translate_en_vi",
  "translate_vi_en",
  "dictation",
  "pronunciation",
  "reading",
  "grammar_context",
  "error_find",
  "writing",
  "dialogue",
  "shadowing",
];

export interface Lesson {
  id: string;
  title: string;
  titleVi: string;
  topic: TopicId;
  /** short grammar / usage note shown before the exercises */
  intro: string;
  exercises: Exercise[];
}
export interface Chapter {
  id: string;
  title: string;
  lessons: Lesson[];
}
export interface Unit {
  id: string;
  title: string;
  chapters: Chapter[];
}
export interface Level {
  id: CefrLevel;
  title: string;
  description: string;
  units: Unit[];
}

export interface PlacementItem {
  id: string;
  level: CefrLevel;
  prompt: string;
  options: string[];
  answer: number;
}
