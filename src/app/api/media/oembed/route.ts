import { NextResponse } from "next/server";
import { rateLimited, requestUser } from "@/lib/server/guard";
import { safeFetchText } from "@/lib/server/safe-fetch";
import { parseYouTubeId, youtubeThumb, youtubeUrl } from "@/features/english/lib/media";

// Title and channel of a YouTube video via the public oEmbed endpoint (no API key needed).
export async function GET(req: Request) {
  const user = await requestUser(req, true);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (rateLimited(`oembed|${user}`, 120)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const id = parseYouTubeId(new URL(req.url).searchParams.get("url") ?? "");
  if (!id) return NextResponse.json({ error: "bad_url" }, { status: 400 });
  try {
    const raw = await safeFetchText(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(youtubeUrl(id))}`, { maxBytes: 100_000 });
    const j = JSON.parse(raw) as { title?: string; author_name?: string; thumbnail_url?: string };
    return NextResponse.json({ id, title: j.title ?? "", channel: j.author_name ?? "", thumbnail: j.thumbnail_url ?? youtubeThumb(id) });
  } catch {
    // private / removed videos or no network: the video can still be saved with a title the user types
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
}
