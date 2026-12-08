import { NextResponse } from "next/server";
import { rateLimited, requestUser } from "@/lib/server/guard";

// Optional: search YouTube with the YouTube Data API v3. The key stays on the server.
const KEY = process.env.YOUTUBE_API_KEY;

export async function GET(req: Request) {
  if (!KEY) return NextResponse.json({ error: "not_configured" }, { status: 501 });
  const user = await requestUser(req, process.env.AI_ALLOW_LOCAL === "true");
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (rateLimited(`yt|${user}`, 30)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") ?? "").trim().slice(0, 200);
  if (!q) return NextResponse.json({ error: "q" }, { status: 400 });
  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    maxResults: "12",
    q,
    relevanceLanguage: "en",
    safeSearch: "moderate",
    videoEmbeddable: "true",
    key: KEY,
  });
  if (sp.get("captions") === "1") params.set("videoCaption", "closedCaption");
  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return NextResponse.json({ error: "search_failed" }, { status: 502 });
  const j = (await res.json()) as { items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string; publishedAt?: string; thumbnails?: { medium?: { url?: string } } } }[] };
  return NextResponse.json({
    items: (j.items ?? [])
      .filter((i) => i.id?.videoId)
      .map((i) => ({ id: i.id!.videoId!, title: i.snippet?.title ?? "", channel: i.snippet?.channelTitle ?? "", publishedAt: i.snippet?.publishedAt ?? null, thumbnail: i.snippet?.thumbnails?.medium?.url ?? null })),
  });
}
