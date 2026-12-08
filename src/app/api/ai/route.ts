import { NextResponse } from "next/server";
import { rateLimited, requestUser } from "@/lib/server/guard";
import { buildPrompt, parseResult, validateRequest } from "@/features/ai/prompts";

// Keys are read on the server only and never sent to the browser.
const OPENAI_KEY = process.env.OPENAI_API_KEY;
const GEMINI_KEY = process.env.GEMINI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-5.4-nano";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";

async function callOpenAI(system: string, user: string): Promise<string> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`openai ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = await res.json();
  return j.choices?.[0]?.message?.content ?? "";
}

async function callGemini(system: string, user: string): Promise<string> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": GEMINI_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = await res.json();
  return j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
}

export async function POST(req: Request) {
  if (!OPENAI_KEY && !GEMINI_KEY) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const user = await requestUser(req, process.env.AI_ALLOW_LOCAL === "true");
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (rateLimited(`ai|${user}`, 40)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const parsed = validateRequest(await req.json().catch(() => null));
  if (typeof parsed === "string") return NextResponse.json({ error: parsed }, { status: 400 });

  const { system, user: content } = buildPrompt(parsed);
  try {
    const raw = OPENAI_KEY ? await callOpenAI(system, content) : await callGemini(system, content);
    return NextResponse.json(parseResult(parsed.task, raw));
  } catch (e) {
    console.error("[ai]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "ai_failed" }, { status: 502 });
  }
}
