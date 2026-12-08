// Shared by the /api/ai route (server) and tests. No secrets here.

export type AiTask = "summarize" | "classify" | "extract_tasks" | "quiz" | "tutor_chat" | "writing_feedback" | "explain_word" | "media_vocab";
export const AI_TASKS: AiTask[] = ["summarize", "classify", "extract_tasks", "quiz", "tutor_chat", "writing_feedback", "explain_word", "media_vocab"];
export const TUTOR_SCENARIOS = ["free", "interview", "meeting", "travel", "tech", "speaking_test", "smalltalk"] as const;
export type TutorScenario = (typeof TUTOR_SCENARIOS)[number];
const SCENARIO_TEXT: Record<TutorScenario, string> = {
  free: "a friendly free conversation about the learner's day, work and interests",
  interview: "a job interview for an engineering role; you are the interviewer and ask one question at a time",
  meeting: "a work meeting; you are a colleague discussing a project timeline, problems and next steps",
  travel: "travel situations (airport, hotel, restaurant, asking for directions); you play the staff or local",
  tech: "explaining technology, automation and robotics; ask the learner to explain how things work and push for precise wording",
  speaking_test: "a speaking exam practice: ask one question at a time, from personal topics to abstract discussion",
  smalltalk: "small talk with a new colleague at a coffee break",
};
const LEVELS = ["A2", "B1", "B2", "C1", "C2"];
export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}
export const MAX_AI_TEXT = 20_000;

export interface AiRequest {
  task: AiTask;
  text: string;
  locale: "vi" | "en";
  today?: string;
  folders?: string[];
  tags?: string[];
  /** English tutor: earlier turns (oldest first), learner level, scenario */
  history?: ChatTurn[];
  level?: string;
  scenario?: TutorScenario;
  /** writing task the learner answered / word context */
  prompt?: string;
}

export type AiResult =
  | { task: "summarize"; summary: string }
  | { task: "classify"; tags: string[]; folder: string | null }
  | { task: "extract_tasks"; tasks: { title: string; due_date: string | null; priority: 1 | 2 | 3 | 4 }[] }
  | { task: "quiz"; questions: { q: string; a: string }[] }
  | { task: "tutor_chat"; reply: string; corrections: { wrong: string; right: string; note: string }[] }
  | { task: "writing_feedback"; score: number; corrected: string; comments: { issue: string; suggestion: string }[]; summary: string }
  | { task: "explain_word"; meaning_vi: string; explanation: string; ipa: string; examples: string[] }
  | { task: "media_vocab"; words: { word: string; meaning_vi: string; example: string }[] };

export function validateRequest(body: unknown): AiRequest | string {
  if (!body || typeof body !== "object") return "body";
  const b = body as Record<string, unknown>;
  if (!AI_TASKS.includes(b.task as AiTask)) return "task";
  if (typeof b.text !== "string" || !b.text.trim()) return "text";
  if (b.text.length > MAX_AI_TEXT) return "too_long";
  const strArr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 100) : []);
  return {
    task: b.task as AiTask,
    text: b.text,
    locale: b.locale === "en" ? "en" : "vi",
    today: typeof b.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.today) ? b.today : undefined,
    folders: strArr(b.folders),
    tags: strArr(b.tags),
    history: Array.isArray(b.history)
      ? b.history
          .filter((m): m is ChatTurn => !!m && typeof m === "object" && ((m as ChatTurn).role === "user" || (m as ChatTurn).role === "assistant") && typeof (m as ChatTurn).content === "string")
          .slice(-20)
          .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }))
      : [],
    level: LEVELS.includes(b.level as string) ? (b.level as string) : "B1",
    scenario: TUTOR_SCENARIOS.includes(b.scenario as TutorScenario) ? (b.scenario as TutorScenario) : "free",
    prompt: typeof b.prompt === "string" ? b.prompt.slice(0, 2000) : undefined,
  };
}

export function buildPrompt(r: AiRequest): { system: string; user: string } {
  const lang = r.locale === "vi" ? "Vietnamese" : "English";
  const tutor = `You are LifeUp's English tutor for a Vietnamese learner at CEFR level ${r.level ?? "B1"}. Reply with JSON only, no markdown fences.`;
  const base = `You are LifeUp's note assistant. Answer in ${lang}. Reply with JSON only, no markdown fences. Only use information in the user's text; never invent facts.`;
  switch (r.task) {
    case "summarize":
      return { system: `${base} Schema: {"summary": string} where summary is 3-7 concise markdown bullet points.`, user: r.text };
    case "classify":
      return {
        system: `${base} Suggest up to 5 short lowercase tags (single words or hyphenated) and the best folder. Prefer existing tags and folders when they fit. Existing folders: ${JSON.stringify(r.folders ?? [])}. Existing tags: ${JSON.stringify(r.tags ?? [])}. Schema: {"tags": string[], "folder": string | null}.`,
        user: r.text,
      };
    case "extract_tasks":
      return {
        system: `${base} Today is ${r.today ?? "unknown"}. Extract concrete actionable to-dos from the text. Resolve relative dates against today. Schema: {"tasks": [{"title": string, "due_date": "YYYY-MM-DD" | null, "priority": 1|2|3|4}]} (1 low, 2 normal, 3 high, 4 urgent). Return an empty list if there are none.`,
        user: r.text,
      };
    case "quiz":
      return {
        system: `${base} Create 5 to 8 review questions that test understanding of the user's own reading notes, each with a short answer taken from the notes. Schema: {"questions": [{"q": string, "a": string}]}.`,
        user: r.text,
      };
    case "tutor_chat": {
      const transcript = [...(r.history ?? []), { role: "user" as const, content: r.text }]
        .map((m) => `${m.role === "user" ? "Learner" : "Tutor"}: ${m.content}`)
        .join("\n");
      return {
        system: `${tutor} Scenario: ${SCENARIO_TEXT[r.scenario ?? "free"]}. Stay in the scenario and keep the conversation going with one natural reply (1-4 sentences) that ends with a question, using vocabulary suited to the learner's level. Then list the real mistakes in the learner's LAST message only (grammar, word choice, unnatural phrasing); do not list style preferences, and return an empty list when it is correct. Each correction note is a short explanation in ${lang}. Schema: {"reply": string, "corrections": [{"wrong": string, "right": string, "note": string}]}.`,
        user: transcript,
      };
    }
    case "writing_feedback":
      return {
        system: `${tutor} Assess the learner's writing for the task below. Give a score 0-100 for task completion, grammar, vocabulary and coherence at the learner's level, a corrected version that keeps the learner's ideas, up to 6 specific comments, and a 1-2 sentence summary. Comments and summary in ${lang}. Task: ${r.prompt ?? "free writing"}. Schema: {"score": number, "corrected": string, "comments": [{"issue": string, "suggestion": string}], "summary": string}.`,
        user: r.text,
      };
    case "explain_word":
      return {
        system: `${tutor} Explain the English word or phrase as used in the given context sentence. meaning_vi: short Vietnamese meaning; explanation: 1-2 sentences in ${lang} about usage; ipa: British IPA; examples: 2 short new example sentences. Schema: {"meaning_vi": string, "explanation": string, "ipa": string, "examples": string[]}.`,
        user: `Word: ${r.text}\nContext: ${r.prompt ?? ""}`,
      };
    case "media_vocab":
      return {
        system: `${tutor} From the transcript, pick 8 to 15 words or phrases worth learning at or slightly above the learner's level (skip names and very basic words). For each give a short Vietnamese meaning and the sentence from the transcript where it appears. Schema: {"words": [{"word": string, "meaning_vi": string, "example": string}]}.`,
        user: r.text,
      };
  }
}

function stripFences(s: string) {
  return s.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
}

/** Parse and sanitize model output into the expected shape (throws if unusable). */
export function parseResult(task: AiTask, raw: string): AiResult {
  const j = JSON.parse(stripFences(raw)) as Record<string, unknown>;
  const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  switch (task) {
    case "summarize": {
      const summary = str(j.summary, 4000);
      if (!summary) throw new Error("empty");
      return { task, summary };
    }
    case "classify":
      return {
        task,
        tags: (Array.isArray(j.tags) ? j.tags : []).map((t) => str(t, 40).toLowerCase().replace(/\s+/g, "-")).filter(Boolean).slice(0, 5),
        folder: str(j.folder, 80) || null,
      };
    case "extract_tasks":
      return {
        task,
        tasks: (Array.isArray(j.tasks) ? j.tasks : [])
          .map((x) => x as Record<string, unknown>)
          .map((x) => ({
            title: str(x.title, 300),
            due_date: typeof x.due_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.due_date) ? x.due_date : null,
            priority: ([1, 2, 3, 4].includes(Number(x.priority)) ? Number(x.priority) : 2) as 1 | 2 | 3 | 4,
          }))
          .filter((x) => x.title)
          .slice(0, 30),
      };
    case "quiz":
      return {
        task,
        questions: (Array.isArray(j.questions) ? j.questions : [])
          .map((x) => x as Record<string, unknown>)
          .map((x) => ({ q: str(x.q, 500), a: str(x.a, 1000) }))
          .filter((x) => x.q && x.a)
          .slice(0, 10),
      };
    case "tutor_chat": {
      const reply = str(j.reply, 3000);
      if (!reply) throw new Error("empty");
      return {
        task,
        reply,
        corrections: (Array.isArray(j.corrections) ? j.corrections : [])
          .map((x) => x as Record<string, unknown>)
          .map((x) => ({ wrong: str(x.wrong, 300), right: str(x.right, 300), note: str(x.note, 500) }))
          .filter((x) => x.wrong && x.right && x.wrong !== x.right)
          .slice(0, 8),
      };
    }
    case "writing_feedback": {
      const n = Number(j.score);
      return {
        task,
        score: Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0,
        corrected: str(j.corrected, 6000),
        comments: (Array.isArray(j.comments) ? j.comments : [])
          .map((x) => x as Record<string, unknown>)
          .map((x) => ({ issue: str(x.issue, 500), suggestion: str(x.suggestion, 500) }))
          .filter((x) => x.issue)
          .slice(0, 8),
        summary: str(j.summary, 800),
      };
    }
    case "explain_word":
      return {
        task,
        meaning_vi: str(j.meaning_vi, 300),
        explanation: str(j.explanation, 800),
        ipa: str(j.ipa, 80),
        examples: (Array.isArray(j.examples) ? j.examples : []).map((x) => str(x, 300)).filter(Boolean).slice(0, 3),
      };
    case "media_vocab":
      return {
        task,
        words: (Array.isArray(j.words) ? j.words : [])
          .map((x) => x as Record<string, unknown>)
          .map((x) => ({ word: str(x.word, 80), meaning_vi: str(x.meaning_vi, 200), example: str(x.example, 300) }))
          .filter((x) => x.word && x.meaning_vi)
          .slice(0, 20),
      };
  }
}
