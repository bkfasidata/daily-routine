import { XMLParser } from "fast-xml-parser";

// Pure helpers for English media (YouTube links, podcast RSS). Used by the API routes, the UI and tests.

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

/** YouTube video id from a watch / youtu.be / shorts / embed / live link, or a bare id. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (YT_ID.test(s)) return s;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\.|^music\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
      id = m?.[1] ?? null;
    }
  }
  return id && YT_ID.test(id) ? id : null;
}

export const youtubeUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/** "1:02:03", "62:03", "3723" → seconds. */
export function parseDuration(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return Math.round(v);
  if (typeof v !== "string" || !v.trim()) return null;
  const parts = v.trim().split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return parts.reduce((a, n) => a * 60 + n, 0);
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** Only public http(s) URLs may be fetched by the server (no localhost / private network). */
export function isPublicHttpUrl(input: string): boolean {
  let u: URL;
  try {
    u = new URL(input);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  if (u.username || u.password) return false;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return false;
  if (h.includes(":")) {
    // IPv6 literal: block loopback, link-local, unique-local, IPv4-mapped
    return !(h === "::1" || h === "::" || /^fe[89ab]/.test(h) || /^f[cd]/.test(h) || h.startsWith("::ffff:"));
  }
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
  } else if (/^\d+$/.test(h)) return false; // decimal IP form
  return true;
}

export interface FeedEpisode {
  guid: string;
  title: string;
  audioUrl: string;
  link: string | null;
  publishedAt: string | null;
  durationSec: number | null;
  description: string;
}
export interface ParsedFeed {
  title: string;
  description: string;
  image: string | null;
  link: string | null;
  episodes: FeedEpisode[];
}

const text = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (typeof v === "object" && "#text" in (v as Record<string, unknown>)) return String((v as Record<string, unknown>)["#text"]);
  return "";
};
const arr = <T,>(v: T | T[] | undefined): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);

/** Strip tags and decode the few entities feeds commonly use. */
export function plainText(html: string, max = 600): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Parse an RSS 2.0 podcast feed (iTunes tags supported). Throws when it isn't a feed. */
export function parseFeed(xml: string, maxEpisodes = 100): ParsedFeed {
  const p = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", processEntities: true, htmlEntities: true });
  const doc = p.parse(xml) as Record<string, unknown>;
  const channel = (doc.rss as Record<string, unknown> | undefined)?.channel as Record<string, unknown> | undefined;
  if (!channel) throw new Error("not_rss");
  const img = channel["itunes:image"] as Record<string, unknown> | undefined;
  const image = (img?.["@_href"] as string) || text((channel.image as Record<string, unknown> | undefined)?.url) || null;
  const episodes: FeedEpisode[] = [];
  for (const raw of arr(channel.item as Record<string, unknown> | Record<string, unknown>[])) {
    const enc = arr(raw.enclosure as Record<string, unknown> | Record<string, unknown>[]).find((e) => typeof e["@_url"] === "string" && (!e["@_type"] || String(e["@_type"]).startsWith("audio")));
    const audioUrl = enc?.["@_url"] as string | undefined;
    if (!audioUrl || !/^https?:\/\//.test(audioUrl)) continue;
    const pub = text(raw.pubDate);
    const date = pub ? new Date(pub) : null;
    episodes.push({
      guid: text(raw.guid) || audioUrl,
      title: plainText(text(raw.title), 300) || "Untitled",
      audioUrl,
      link: text(raw.link) || null,
      publishedAt: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null,
      durationSec: parseDuration(text(raw["itunes:duration"])),
      description: plainText(text(raw["itunes:summary"]) || text(raw.description)),
    });
    if (episodes.length >= maxEpisodes) break;
  }
  return {
    title: plainText(text(channel.title), 300),
    description: plainText(text(channel.description) || text(channel["itunes:summary"])),
    image: image && /^https?:\/\//.test(image) ? image : null,
    link: text(channel.link) || null,
    episodes,
  };
}

/** Split a pasted transcript into tokens; words are clickable, the rest is kept as-is. */
export function tokenize(transcript: string): { t: string; word: boolean; start: number }[] {
  const out: { t: string; word: boolean; start: number }[] = [];
  let start = 0;
  for (const t of transcript.split(/([A-Za-z][A-Za-z'’-]*)/)) {
    if (t) out.push({ t, word: /^[A-Za-z]/.test(t), start });
    start += t.length;
  }
  return out;
}

/** The sentence around character position `at` (used as the flashcard example). */
export function sentenceAround(textIn: string, at: number): string {
  const start = Math.max(textIn.lastIndexOf(".", at - 1), textIn.lastIndexOf("!", at - 1), textIn.lastIndexOf("?", at - 1), textIn.lastIndexOf("\n", at - 1)) + 1;
  const ends = [".", "!", "?", "\n"].map((c) => textIn.indexOf(c, at)).filter((i) => i >= 0);
  const end = ends.length ? Math.min(...ends) + 1 : textIn.length;
  return textIn.slice(start, end).trim().slice(0, 300);
}

/**
 * Listening time: whole minutes are logged as they accumulate; the remainder carries over
 * so short sessions add up instead of being lost.
 */
export function takeWholeMinutes(pendingSec: number): { minutes: number; rest: number } {
  const minutes = Math.floor(pendingSec / 60);
  return { minutes, rest: pendingSec - minutes * 60 };
}
