import { getDB } from "@/lib/db/db";
import { detId, insert, remove, update } from "@/lib/db/repo";
import { getSupabase } from "@/lib/supabase/client";
import type { EnMedia, FlashSource, PodcastFeed } from "@/lib/types";
import { addCustomCard, logEnglishMinutes } from "./english-service";
import { parseYouTubeId, takeWholeMinutes, youtubeThumb, youtubeUrl, type FeedEpisode, type ParsedFeed } from "./media";

export class MediaError extends Error {}

async function authHeaders(): Promise<Record<string, string>> {
  const h: Record<string, string> = {};
  const sb = getSupabase();
  if (sb) {
    const { data } = await sb.auth.getSession();
    if (data.session) h.Authorization = `Bearer ${data.session.access_token}`;
  }
  return h;
}

async function getJson<T>(path: string): Promise<T> {
  if (typeof navigator !== "undefined" && !navigator.onLine) throw new MediaError("offline");
  const res = await fetch(path, { headers: await authHeaders() });
  if (res.status === 501) throw new MediaError("notConfigured");
  if (res.status === 401) throw new MediaError("needLogin");
  if (!res.ok) throw new MediaError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "error");
  return res.json();
}

export const fetchFeed = (url: string) => getJson<ParsedFeed>(`/api/media/rss?url=${encodeURIComponent(url)}`);
export const fetchOembed = (url: string) => getJson<{ id: string; title: string; channel: string; thumbnail: string }>(`/api/media/oembed?url=${encodeURIComponent(url)}`);
export const searchYouTube = (q: string, captions: boolean) =>
  getJson<{ items: { id: string; title: string; channel: string; publishedAt: string | null; thumbnail: string | null }[] }>(`/api/media/youtube-search?q=${encodeURIComponent(q)}${captions ? "&captions=1" : ""}`);

async function upsertMedia(kind: EnMedia["kind"], key: string, fields: Partial<Omit<EnMedia, "id" | "user_id" | "kind" | "external_key">>): Promise<EnMedia> {
  const id = await detId(`med|${kind}|${key}`);
  const existing = await getDB().en_media.get(id);
  if (existing && !existing.deleted_at) return existing;
  const row = {
    kind,
    external_key: key,
    url: fields.url!,
    audio_url: fields.audio_url ?? null,
    feed_url: fields.feed_url ?? null,
    title: fields.title ?? "",
    source: fields.source ?? null,
    thumbnail: fields.thumbnail ?? null,
    published_at: fields.published_at ?? null,
    duration_sec: fields.duration_sec ?? null,
    position_sec: 0,
    seconds_listened: 0,
    transcript: null,
    notes: null,
    level: null,
    status: "saved" as const,
    done_at: null,
  };
  if (existing) return (await update("en_media", id, { ...row, deleted_at: null }))!;
  return insert("en_media", { id, ...row });
}

/** Save a YouTube video by link. Title comes from oEmbed when online; the user may type one. */
export async function saveVideo(link: string, meta?: { title?: string; channel?: string; thumbnail?: string }): Promise<EnMedia> {
  const vid = parseYouTubeId(link);
  if (!vid) throw new MediaError("badUrl");
  let info = meta;
  if (!info?.title) info = await fetchOembed(youtubeUrl(vid)).catch(() => meta);
  return upsertMedia("video", vid, { url: youtubeUrl(vid), title: info?.title || youtubeUrl(vid), source: info?.channel ?? null, thumbnail: info?.thumbnail ?? youtubeThumb(vid) });
}

export function saveEpisode(feed: { url: string; title: string; image: string | null }, ep: FeedEpisode): Promise<EnMedia> {
  return upsertMedia("episode", ep.guid.slice(0, 500), {
    url: ep.link && /^https?:\/\//.test(ep.link) ? ep.link : ep.audioUrl,
    audio_url: ep.audioUrl,
    feed_url: feed.url,
    title: ep.title,
    source: feed.title,
    thumbnail: feed.image,
    published_at: ep.publishedAt,
    duration_sec: ep.durationSec,
  });
}

/** Follow a podcast: fetches the feed once to check it and store its title and artwork. */
export async function addFeed(url: string): Promise<{ feed: PodcastFeed; parsed: ParsedFeed }> {
  const clean = url.trim();
  const parsed = await fetchFeed(clean);
  const id = await detId(`pf|${clean}`);
  const fields = { url: clean, title: parsed.title || clean, image: parsed.image, description: parsed.description || null, last_fetched_at: new Date().toISOString() };
  const existing = await getDB().en_podcast_feeds.get(id);
  const feed = existing ? (await update("en_podcast_feeds", id, { ...fields, deleted_at: null }))! : await insert("en_podcast_feeds", { id, ...fields });
  return { feed, parsed };
}
export const deleteFeed = (id: string) => remove("en_podcast_feeds", id);
export const deleteMedia = (id: string) => remove("en_media", id);

export const saveMediaText = (id: string, patch: { transcript?: string | null; notes?: string | null; title?: string; level?: EnMedia["level"] }) => update("en_media", id, patch);

export async function setMediaDone(m: EnMedia, done: boolean) {
  return update("en_media", m.id, { status: done ? "done" : m.seconds_listened > 0 ? "in_progress" : "saved", done_at: done ? (m.done_at ?? new Date().toISOString()) : null });
}

/**
 * Store playback position and add listened seconds. Whole minutes go to the English time log
 * (and focus XP); the remainder is kept on this device until it adds up to a minute.
 */
const pending = new Map<string, number>();
export async function recordListening(m: EnMedia, positionSec: number, listenedSec: number) {
  const total = (pending.get(m.id) ?? 0) + Math.max(0, listenedSec);
  const { minutes, rest } = takeWholeMinutes(total);
  pending.set(m.id, rest);
  const fresh = (await getDB().en_media.get(m.id)) ?? m;
  await update("en_media", m.id, {
    position_sec: Math.max(0, Math.round(positionSec)),
    seconds_listened: fresh.seconds_listened + Math.round(Math.max(0, listenedSec)),
    status: fresh.status === "done" ? "done" : "in_progress",
  });
  if (minutes > 0) return logEnglishMinutes(minutes, m.title.slice(0, 200), m.kind === "video" ? "en_video" : "en_podcast", m.id);
  return 0;
}

/** A word picked from a transcript becomes a flashcard with its sentence as the example. */
export function addMediaWord(m: EnMedia, word: string, meaning: string, example: string) {
  const source: FlashSource = m.kind === "video" ? "video" : "podcast";
  return addCustomCard(word, meaning, example, source, m.id);
}
