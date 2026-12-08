// Shared by the /api/ai route (server) and tests. No secrets here.

export type AiTask = "summarize" | "classify" | "extract_tasks" | "quiz";
export const AI_TASKS: AiTask[] = ["summarize", "classify", "extract_tasks", "quiz"];
export const MAX_AI_TEXT = 20_000;

export interface AiRequest {
  task: AiTask;
  text: string;
  locale: "vi" | "en";
  today?: string;
  folders?: string[];
  tags?: string[];
}

export type AiResult =
  | { task: "summarize"; summary: string }
  | { task: "classify"; tags: string[]; folder: string | null }
  | { task: "extract_tasks"; tasks: { title: string; due_date: string | null; priority: 1 | 2 | 3 | 4 }[] }
  | { task: "quiz"; questions: { q: string; a: string }[] };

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
  };
}

export function buildPrompt(r: AiRequest): { system: string; user: string } {
  const lang = r.locale === "vi" ? "Vietnamese" : "English";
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
  }
}
