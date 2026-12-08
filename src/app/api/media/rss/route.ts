import { NextResponse } from "next/server";
import { rateLimited, requestUser } from "@/lib/server/guard";
import { safeFetchText } from "@/lib/server/safe-fetch";
import { isPublicHttpUrl, parseFeed } from "@/features/english/lib/media";

// Podcast feeds are fetched by the server because most hosts don't allow cross-origin reads.
export async function GET(req: Request) {
  const user = await requestUser(req, true);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (rateLimited(`rss|${user}`, 60)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const url = new URL(req.url).searchParams.get("url") ?? "";
  if (!isPublicHttpUrl(url)) return NextResponse.json({ error: "bad_url" }, { status: 400 });
  try {
    const xml = await safeFetchText(url, { accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5" });
    return NextResponse.json(parseFeed(xml), { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "error";
    return NextResponse.json({ error: msg === "not_rss" ? "not_rss" : "fetch_failed" }, { status: 502 });
  }
}
