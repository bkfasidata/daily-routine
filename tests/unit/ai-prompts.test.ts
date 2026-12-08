import { describe, expect, it } from "vitest";
import { buildPrompt, parseResult, validateRequest } from "@/features/ai/prompts";

describe("AI request/response handling", () => {
  it("validates requests", () => {
    expect(validateRequest({ task: "hack", text: "x" })).toBe("task");
    expect(validateRequest({ task: "summarize", text: "  " })).toBe("text");
    expect(validateRequest({ task: "summarize", text: "a".repeat(20001) })).toBe("too_long");
    expect(validateRequest({ task: "quiz", text: "notes", locale: "en" })).toMatchObject({ task: "quiz", locale: "en" });
  });
  it("puts today into the extract prompt", () => {
    const p = buildPrompt({ task: "extract_tasks", text: "gọi khách mai", locale: "vi", today: "2026-12-08" });
    expect(p.system).toContain("2026-12-08");
    expect(p.system).toContain("Vietnamese");
  });
  it("sanitizes model output", () => {
    const r = parseResult("extract_tasks", '```json\n{"tasks":[{"title":"Gửi báo giá","due_date":"2026-12-09","priority":3},{"title":"","priority":9},{"title":"Gọi điện","due_date":"mai","priority":"x"}]}\n```');
    expect(r).toEqual({ task: "extract_tasks", tasks: [{ title: "Gửi báo giá", due_date: "2026-12-09", priority: 3 }, { title: "Gọi điện", due_date: null, priority: 2 }] });
    expect(parseResult("classify", '{"tags":["Robot Arm","plc"],"folder":"Công việc"}')).toEqual({ task: "classify", tags: ["robot-arm", "plc"], folder: "Công việc" });
    expect(() => parseResult("summarize", '{"summary":""}')).toThrow();
  });
});
