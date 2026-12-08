"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { CheckCircle2, Headphones, Loader2, Play, Plus, Rss, Search, Trash2, Tv as Youtube } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BentoCard } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useRows } from "@/lib/hooks/use-data";
import { useDateLocale, useT, type MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { EnMedia, PodcastFeed } from "@/lib/types";
import { formatClock, plainText, type ParsedFeed } from "../lib/media";
import { MediaError, addFeed, deleteFeed, deleteMedia, fetchFeed, saveEpisode, saveVideo, searchYouTube } from "../lib/media-service";
import { EnglishTabs } from "./shared";

export function mediaErrorKey(e: unknown): MessageKey {
  const m = e instanceof MediaError ? e.message : "";
  if (m === "badUrl" || m === "bad_url") return "en.media.badUrl";
  if (m === "not_rss") return "en.media.notRss";
  if (m === "notConfigured") return "en.media.searchOff";
  if (m === "offline") return "ai.offline";
  if (m === "needLogin") return "ai.needLogin";
  return "en.media.loadFailed";
}

type Tab = "videos" | "podcasts";

export function MediaPage() {
  const t = useT();
  const media = useRows("en_media");
  const feeds = useRows("en_podcast_feeds");
  const [tab, setTab] = useState<Tab>("videos");
  if (!media || !feeds) return <Skeleton className="h-96 rounded-3xl" />;
  return (
    <div className="space-y-4">
      <EnglishTabs />
      <div className="flex gap-1 rounded-xl bg-muted p-1 sm:w-fit">
        {(["videos", "podcasts"] as Tab[]).map((x) => (
          <button key={x} onClick={() => setTab(x)} aria-pressed={tab === x} className={cn("flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-sm sm:flex-none", tab === x ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}>
            {x === "videos" ? <Youtube className="size-4" /> : <Headphones className="size-4" />}
            {t(`en.media.${x}`)}
          </button>
        ))}
      </div>
      {tab === "videos" ? <Videos items={media.filter((m) => m.kind === "video")} /> : <Podcasts feeds={feeds} items={media.filter((m) => m.kind === "episode")} />}
    </div>
  );
}

function MediaCard({ m }: { m: EnMedia }) {
  const t = useT();
  return (
    <li className="group relative overflow-hidden rounded-2xl border border-border bg-card" data-testid="media-card">
      <Link href={`/english/media/${m.id}`} className="block">
        <div className="relative aspect-video bg-muted">
          {m.thumbnail && (
            // external thumbnails (YouTube / podcast artwork): plain img, no optimisation proxy
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.thumbnail} alt="" loading="lazy" className="size-full object-cover" referrerPolicy="no-referrer" />
          )}
          {m.duration_sec ? <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 text-[11px] text-white">{formatClock(m.duration_sec)}</span> : null}
          {m.status === "done" && <CheckCircle2 className="absolute left-2 top-2 size-5 rounded-full bg-white text-emerald-500" />}
        </div>
        <div className="space-y-0.5 p-3">
          <p className="line-clamp-2 text-sm font-medium">{m.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {m.source}
            {m.seconds_listened >= 60 && ` · ${t("en.media.minutesListened", { m: Math.floor(m.seconds_listened / 60) })}`}
          </p>
        </div>
      </Link>
      <button aria-label={t("en.media.remove")} onClick={() => deleteMedia(m.id)} className="absolute right-2 top-2 hidden rounded-full bg-black/60 p-1.5 text-white group-hover:block">
        <Trash2 className="size-3.5" />
      </button>
    </li>
  );
}

function Videos({ items }: { items: EnMedia[] }) {
  const t = useT();
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [q, setQ] = useState("");
  const [captions, setCaptions] = useState(true);
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchYouTube>>["items"] | null>(null);
  const [searchError, setSearchError] = useState<MessageKey | null>(null);
  const [searching, setSearching] = useState(false);
  const sorted = useMemo(() => [...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [items]);

  async function save(link: string, meta?: { title: string; channel: string; thumbnail?: string }) {
    setBusy(true);
    setError(null);
    try {
      const m = await saveVideo(link, meta);
      router.push(`/english/media/${m.id}`);
    } catch (e) {
      setError(mediaErrorKey(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <BentoCard className="lg:col-span-5" title={t("en.media.addVideo")} icon={<Youtube className="text-red-500" />}>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (url.trim()) save(url.trim());
          }}
        >
          <Input aria-label={t("en.media.videoUrl")} placeholder="https://www.youtube.com/watch?v=…" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" />
          <Button type="submit" disabled={busy || !url.trim()}>
            {busy ? <Loader2 className="animate-spin" /> : <Plus />} {t("en.media.save")}
          </Button>
        </form>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-500">
            {t(error)}
          </p>
        )}
      </BentoCard>
      <BentoCard className="lg:col-span-7" title={t("en.media.searchYt")} icon={<Search />}>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!q.trim()) return;
            setSearching(true);
            setSearchError(null);
            try {
              setResults((await searchYouTube(q.trim(), captions)).items);
            } catch (err) {
              setSearchError(mediaErrorKey(err));
            } finally {
              setSearching(false);
            }
          }}
        >
          <Input className="min-w-0 flex-1" aria-label={t("en.media.searchYt")} value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. how PLCs work" />
          <Button type="submit" variant="outline" disabled={searching || !q.trim()}>
            {searching ? <Loader2 className="animate-spin" /> : <Search />} {t("en.media.search")}
          </Button>
          <label className="flex w-full items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} /> {t("en.media.captionsOnly")}
          </label>
        </form>
        {searchError && <p className="mt-2 text-sm text-muted-foreground">{t(searchError)}</p>}
        {results && (
          <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto">
            {results.map((r) => (
              <li key={r.id} className="flex items-center gap-3">
                {r.thumbnail && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.thumbnail} alt="" className="h-12 w-20 shrink-0 rounded-lg object-cover" referrerPolicy="no-referrer" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm">{plainText(r.title)}</p>
                  <p className="truncate text-xs text-muted-foreground">{plainText(r.channel)}</p>
                </div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => save(r.id, { title: plainText(r.title), channel: plainText(r.channel), thumbnail: r.thumbnail ?? undefined })}>
                  <Plus />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </BentoCard>
      <div className="lg:col-span-12">
        {sorted.length === 0 ? (
          <EmptyState icon={<Youtube />} text={t("en.media.noVideos")} />
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {sorted.map((m) => (
              <MediaCard key={m.id} m={m} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Podcasts({ feeds, items }: { feeds: PodcastFeed[]; items: EnMedia[] }) {
  const t = useT();
  const loc = useDateLocale();
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [parsed, setParsed] = useState<Record<string, ParsedFeed>>({});
  const [loading, setLoading] = useState(false);
  const saved = useMemo(() => [...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [items]);
  const feed = feeds.find((f) => f.id === selected) ?? null;

  async function open(f: PodcastFeed) {
    setSelected(f.id);
    setError(null);
    if (parsed[f.url]) return;
    setLoading(true);
    try {
      const p = await fetchFeed(f.url);
      setParsed((x) => ({ ...x, [f.url]: p }));
    } catch (e) {
      setError(mediaErrorKey(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <BentoCard className="lg:col-span-5" title={t("en.media.addFeed")} icon={<Rss className="text-orange-500" />}>
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!url.trim()) return;
            setBusy(true);
            setError(null);
            try {
              const r = await addFeed(url);
              setParsed((x) => ({ ...x, [r.feed.url]: r.parsed }));
              setSelected(r.feed.id);
              setUrl("");
            } catch (err) {
              setError(mediaErrorKey(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Input aria-label={t("en.media.feedUrl")} placeholder="https://…/feed.xml" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" />
          <Button type="submit" disabled={busy || !url.trim()}>
            {busy ? <Loader2 className="animate-spin" /> : <Plus />} {t("en.media.follow")}
          </Button>
        </form>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-500">
            {t(error)}
          </p>
        )}
        {feeds.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("en.media.noFeeds")}</p>
        ) : (
          <ul className="mt-3 space-y-1">
            {feeds.map((f) => (
              <li key={f.id} className={cn("group flex items-center gap-3 rounded-xl p-2 hover:bg-muted", selected === f.id && "bg-muted")}>
                <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => open(f)} data-testid="feed">
                  {f.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f.image} alt="" className="size-10 shrink-0 rounded-lg object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <Headphones className="size-10 shrink-0 rounded-lg bg-muted p-2" />
                  )}
                  <span className="truncate text-sm font-medium">{f.title}</span>
                </button>
                <Button variant="ghost" size="icon-sm" aria-label={t("en.media.unfollow")} onClick={() => deleteFeed(f.id)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </BentoCard>

      <BentoCard className="lg:col-span-7" title={feed ? feed.title : t("en.media.episodes")} icon={<Headphones />}>
        {loading && <Skeleton className="h-40" />}
        {feed && parsed[feed.url] && (
          <ul className="max-h-[28rem] space-y-1 overflow-y-auto">
            {parsed[feed.url].episodes.map((ep) => (
              <li key={ep.guid} className="flex items-center gap-3 rounded-xl p-2 hover:bg-muted" data-testid="episode">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-medium">{ep.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {ep.publishedAt && format(new Date(ep.publishedAt), "d MMM yyyy", { locale: loc })}
                    {ep.durationSec ? ` · ${formatClock(ep.durationSec)}` : ""}
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={async () => {
                    const m = await saveEpisode(feed, ep);
                    router.push(`/english/media/${m.id}`);
                  }}
                >
                  <Play /> {t("en.media.listen")}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {!feed && !loading && <p className="text-sm text-muted-foreground">{feeds.length ? "←" : t("en.media.noFeeds")}</p>}
      </BentoCard>

      {saved.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-12 lg:grid-cols-4">
          {saved.map((m) => (
            <MediaCard key={m.id} m={m} />
          ))}
        </ul>
      )}
    </div>
  );
}
