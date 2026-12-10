"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BookCheck, BookOpen, Clock, FileText, Plus } from "lucide-react";
import { BentoCard, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ProgressBar } from "@/components/ui/progress-ring";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { useRows } from "@/lib/hooks/use-data";
import { useDateLocale, useT } from "@/lib/i18n";
import { lastNDays, toDateKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { BookStatus } from "@/lib/types";
import { pagesByDay, progressPct, readingStats } from "../lib/reading-logic";
import { BookCover } from "./book-cover";
import { BookForm } from "./book-form";

type Tab = "all" | BookStatus;

export function ReadingPage() {
  const t = useT();
  const loc = useDateLocale();
  const books = useRows("books");
  const sessions = useRows("reading_sessions");
  const [tab, setTab] = useState<Tab>("reading");
  const [adding, setAdding] = useState(false);

  const year = toDateKey().slice(0, 4);
  const stats = useMemo(() => (books && sessions ? readingStats(books, sessions, `${year}-01-01`, `${year}-12-31`) : null), [books, sessions, year]);
  const chart = useMemo(() => (sessions ? pagesByDay(sessions, lastNDays(14)) : []), [sessions]);

  if (!books || !sessions || !stats) return <Skeleton className="h-96 rounded-3xl" />;
  const counts: Record<Tab, number> = {
    all: books.length,
    reading: books.filter((b) => b.status === "reading").length,
    want: books.filter((b) => b.status === "want").length,
    read: books.filter((b) => b.status === "read").length,
  };
  const shown = books
    .filter((b) => tab === "all" || b.status === tab)
    .sort((a, b) => (b.finished_at ?? b.updated_at).localeCompare(a.finished_at ?? a.updated_at));

  const tiles = [
    { label: t("reading.booksRead"), value: stats.booksFinished, icon: BookCheck, color: "text-emerald-500" },
    { label: t("reading.pagesRead"), value: stats.pages.toLocaleString(), icon: FileText, color: "text-amber-500" },
    { label: t("reading.hoursRead"), value: (stats.minutes / 60).toFixed(1), icon: Clock, color: "text-sky-500" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3 lg:grid-cols-[repeat(3,1fr)_2fr]">
        {tiles.map(({ label, value, icon: I, color }, i) => (
          <BentoCard key={label} delay={i * 0.04} className="p-4">
            <I className={cn("size-5", color)} />
            <p className="mt-2 text-2xl font-bold tabular-nums">{value}</p>
            <p className="text-xs text-muted-foreground">
              {label} · {t("reading.thisYear")}
            </p>
          </BentoCard>
        ))}
        <BentoCard delay={0.12} className="col-span-3 p-4 lg:col-span-1" title={t("reading.last14")}>
          <div className="h-28">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart.map((d) => ({ ...d, label: format(new Date(`${d.date}T00:00`), "d/M", { locale: loc }) }))} margin={{ left: -24, right: 4, top: 4 }}>
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={10} stroke="var(--muted-foreground)" interval={2} />
                <YAxis tickLine={false} axisLine={false} fontSize={10} stroke="var(--muted-foreground)" allowDecimals={false} />
                <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} formatter={(v) => [`${v}`, t("reading.pages")]} />
                <Bar dataKey="pages" fill="#f59e0b" radius={[5, 5, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </BentoCard>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={t("reading.status")} className="flex gap-1 overflow-x-auto rounded-xl bg-muted p-1">
          {(["reading", "want", "read", "all"] as Tab[]).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cn("shrink-0 rounded-lg px-3 py-1.5 text-sm", tab === k ? "bg-card font-medium shadow-sm" : "text-muted-foreground")}
            >
              {k === "all" ? t("common.all") : t(`reading.${k}`)} <span className="text-xs opacity-60">{counts[k]}</span>
            </button>
          ))}
        </div>
        <span className="flex-1" />
        <Button onClick={() => setAdding(true)}>
          <Plus /> {t("reading.add")}
        </Button>
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={<BookOpen />} text={t("reading.empty")} action={<Button size="sm" onClick={() => setAdding(true)}><Plus /> {t("reading.add")}</Button>} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {shown.map((b) => {
            const pct = Math.round(progressPct(b) * 100);
            return (
              <Link key={b.id} href={`/reading/book?id=${b.id}`} data-testid="book-card">
                <Card className="h-full p-3 transition hover:-translate-y-0.5 hover:shadow-md">
                  <BookCover book={b} />
                  <h3 className="mt-2 line-clamp-2 text-sm font-semibold leading-snug">{b.title}</h3>
                  {b.authors && <p className="truncate text-xs text-muted-foreground">{b.authors}</p>}
                  {b.status !== "want" && (
                    <div className="mt-2 space-y-1">
                      <ProgressBar value={pct / 100} color={b.status === "read" ? "#10b981" : "#f59e0b"} />
                      <p className="text-[11px] text-muted-foreground">
                        {pct}%{b.total_pages ? ` · ${t("reading.pageOf", { a: b.current_page, b: b.total_pages })}` : ""}
                      </p>
                    </div>
                  )}
                </Card>
              </Link>
            );
          })}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t("reading.goalHint")}</p>
      <Dialog open={adding} onOpenChange={setAdding} title={t("reading.add")} className="sm:max-w-xl">
        {adding && <BookForm onDone={() => setAdding(false)} />}
      </Dialog>
    </div>
  );
}
