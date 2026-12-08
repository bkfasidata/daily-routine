import { beforeEach, describe, expect, it, vi } from "vitest";
import { LifeUpDB, getDB, setDB } from "@/lib/db/db";
import { setCurrentUser } from "@/lib/db/repo";
import { formatClock, isPublicHttpUrl, parseDuration, parseFeed, parseYouTubeId, sentenceAround, takeWholeMinutes, tokenize } from "@/features/english/lib/media";
import { addMediaWord, recordListening, saveEpisode, saveVideo } from "@/features/english/lib/media-service";
import { appendMessages, createChat, historyFor } from "@/features/english/lib/tutor-service";
import { buildPrompt, parseResult, validateRequest } from "@/features/ai/prompts";

describe("YouTube links", () => {
  it("accepts every common link form and rejects others", () => {
    const id = "dQw4w9WgXcQ";
    for (const u of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://youtube.com/watch?v=${id}&t=42s`,
      `https://m.youtube.com/watch?v=${id}`,
      `https://youtu.be/${id}?si=abc`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube.com/live/${id}`,
      `https://www.youtube-nocookie.com/embed/${id}`,
      id,
    ])
      expect(parseYouTubeId(u), u).toBe(id);
    for (const u of ["https://vimeo.com/123", "https://www.youtube.com/watch?v=short", "not a url", "https://evil.com/watch?v=dQw4w9WgXcQ"]) expect(parseYouTubeId(u), u).toBeNull();
  });
});

describe("server fetch guard", () => {
  it("allows public http(s) only", () => {
    expect(isPublicHttpUrl("https://feeds.example.com/podcast.xml")).toBe(true);
    expect(isPublicHttpUrl("http://8.8.8.8/feed")).toBe(true);
    for (const u of [
      "file:///etc/passwd",
      "ftp://x.com/a",
      "http://localhost:3000",
      "http://127.0.0.1/",
      "http://10.1.2.3/",
      "http://172.20.0.1/",
      "http://192.168.1.1/",
      "http://169.254.169.254/latest/meta-data",
      "http://[::1]/",
      "http://[fd00::1]/",
      "http://2130706433/",
      "http://user:pw@example.com/",
      "http://metadata.google.internal/",
    ])
      expect(isPublicHttpUrl(u), u).toBe(false);
  });
});

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
<channel>
  <title>Engineering English &amp; More</title>
  <description><![CDATA[<p>Weekly <b>talks</b></p>]]></description>
  <itunes:image href="https://cdn.example.com/art.jpg"/>
  <item>
    <title>Ep 2: Sensors</title>
    <guid isPermaLink="false">ep-2</guid>
    <pubDate>Tue, 01 Dec 2026 08:00:00 GMT</pubDate>
    <itunes:duration>12:30</itunes:duration>
    <enclosure url="https://cdn.example.com/ep2.mp3" type="audio/mpeg" length="1"/>
    <description>About sensors</description>
  </item>
  <item>
    <title>Video only</title>
    <enclosure url="https://cdn.example.com/v.mp4" type="video/mp4"/>
  </item>
  <item>
    <title>Ep 1</title>
    <itunes:duration>3723</itunes:duration>
    <enclosure url="https://cdn.example.com/ep1.mp3"/>
  </item>
</channel>
</rss>`;

describe("podcast RSS", () => {
  it("parses title, artwork and audio episodes", () => {
    const f = parseFeed(FEED);
    expect(f.title).toBe("Engineering English & More");
    expect(f.description).toBe("Weekly talks");
    expect(f.image).toBe("https://cdn.example.com/art.jpg");
    expect(f.episodes).toHaveLength(2); // the video enclosure is skipped
    expect(f.episodes[0]).toMatchObject({ guid: "ep-2", title: "Ep 2: Sensors", audioUrl: "https://cdn.example.com/ep2.mp3", durationSec: 750, publishedAt: "2026-12-01T08:00:00.000Z" });
    expect(f.episodes[1]).toMatchObject({ guid: "https://cdn.example.com/ep1.mp3", durationSec: 3723 });
  });
  it("rejects non-feeds", () => {
    expect(() => parseFeed("<html><body>hi</body></html>")).toThrow("not_rss");
  });
  it("durations and clock", () => {
    expect(parseDuration("1:02:03")).toBe(3723);
    expect(parseDuration("bad")).toBeNull();
    expect(formatClock(3723)).toBe("1:02:03");
    expect(formatClock(75)).toBe("1:15");
  });
});

describe("transcripts", () => {
  it("tokenizes words with positions and finds the sentence", () => {
    const text = "Robots are fast. The gripper can't slip! Next line";
    const toks = tokenize(text);
    expect(toks.filter((t) => t.word).map((t) => t.t)).toEqual(["Robots", "are", "fast", "The", "gripper", "can't", "slip", "Next", "line"]);
    expect(toks.map((t) => t.t).join("")).toBe(text);
    const g = toks.find((t) => t.t === "gripper")!;
    expect(text.slice(g.start, g.start + 7)).toBe("gripper");
    expect(sentenceAround(text, g.start)).toBe("The gripper can't slip!");
  });
});

describe("listening time and media rows", () => {
  let n = 0;
  beforeEach(() => {
    setDB(new LifeUpDB(`media-${++n}`));
    setCurrentUser("u1");
  });

  it("whole minutes are logged; remainders add up", async () => {
    expect(takeWholeMinutes(130)).toEqual({ minutes: 2, rest: 10 });
    const m = await saveVideo("https://youtu.be/dQw4w9WgXcQ", { title: "Talk", channel: "Ch" });
    expect(await saveVideo("https://www.youtube.com/watch?v=dQw4w9WgXcQ", { title: "x" })).toMatchObject({ id: m.id }); // no duplicates
    await recordListening(m, 40, 40);
    expect(await getDB().time_logs.count()).toBe(0);
    await recordListening(m, 85, 45); // 40 + 45 = 85 s → 1 minute, 25 s carried
    const logs = await getDB().time_logs.toArray();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ activity: "english", minutes: 1, source_type: "en_video", source_id: m.id });
    const row = (await getDB().en_media.get(m.id))!;
    expect(row).toMatchObject({ position_sec: 85, seconds_listened: 85, status: "in_progress" });
  });

  it("episodes and words picked from a transcript", async () => {
    const f = parseFeed(FEED);
    const ep = await saveEpisode({ url: "https://feeds.example.com/x.xml", title: f.title, image: f.image }, f.episodes[0]);
    expect(ep).toMatchObject({ kind: "episode", audio_url: "https://cdn.example.com/ep2.mp3", duration_sec: 750, source: f.title });
    const card = await addMediaWord(ep, "gripper", "tay kẹp", "The gripper can't slip!");
    expect(card).toMatchObject({ front: "gripper", back: "tay kẹp", source_type: "podcast", source_ref: ep.id, state: 0 });
  });

  it("tutor chats keep the history", async () => {
    const c = await createChat("interview", "B2", "Interview");
    await appendMessages(c.id, [{ role: "user", content: "Hi", at: "t" }]);
    await appendMessages(c.id, [{ role: "assistant", content: "Hello!", at: "t" }]);
    const row = (await getDB().en_tutor_chats.get(c.id))!;
    expect(historyFor(row)).toEqual([
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hello!" },
    ]);
  });
});

describe("AI tutor prompts", () => {
  it("validates history, level and scenario", () => {
    const r = validateRequest({ task: "tutor_chat", text: "I go to work yesterday", level: "C1", scenario: "meeting", history: [{ role: "assistant", content: "Hi" }, { role: "system", content: "x" }, "bad"] });
    expect(r).toMatchObject({ level: "C1", scenario: "meeting", history: [{ role: "assistant", content: "Hi" }] });
    expect(validateRequest({ task: "tutor_chat", text: "x", level: "Z9", scenario: "nope" })).toMatchObject({ level: "B1", scenario: "free" });
    const p = buildPrompt(r as never);
    expect(p.system).toContain("C1");
    expect(p.user).toContain("Tutor: Hi\nLearner: I go to work yesterday");
  });
  it("parses and sanitizes model output", () => {
    expect(parseResult("tutor_chat", '```json\n{"reply":"Why?","corrections":[{"wrong":"go","right":"went","note":"quá khứ"},{"wrong":"a","right":"a"}]}\n```')).toEqual({
      task: "tutor_chat",
      reply: "Why?",
      corrections: [{ wrong: "go", right: "went", note: "quá khứ" }],
    });
    expect(() => parseResult("tutor_chat", '{"reply":""}')).toThrow();
    expect(parseResult("writing_feedback", '{"score":140,"corrected":"Ok.","comments":[{"issue":"x","suggestion":"y"}],"summary":"s"}')).toMatchObject({ score: 100, comments: [{ issue: "x" }] });
    expect(parseResult("media_vocab", '{"words":[{"word":"torque","meaning_vi":"mô-men xoắn","example":"…"},{"word":"","meaning_vi":"x"}]}')).toMatchObject({ words: [{ word: "torque" }] });
    expect(parseResult("explain_word", '{"meaning_vi":"bền","explanation":"e","ipa":"/x/","examples":["a","b","c","d"]}')).toMatchObject({ examples: ["a", "b", "c"] });
  });
});

vi.mock("@/lib/supabase/client", () => ({ getSupabase: () => null }));
