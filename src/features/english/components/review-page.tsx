"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { Layers, Plus, Trash2 } from "lucide-react";
import { Rating, type Grade } from "ts-fsrs";
import { toast } from "sonner";
import { BentoCard, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { notifyXp } from "@/components/app/xp-toast";
import { useRows } from "@/lib/hooks/use-data";
import { useDateLocale, useT } from "@/lib/i18n";
import { toDateKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Flashcard } from "@/lib/types";
import { addCustomCard, deleteCard, logEnglishMinutes, previewIntervals, reviewCard, reviewQueue } from "../lib/english-service";
import { EnglishTabs, SpeakButton } from "./shared";

export function fmtInterval(due: Date, now = new Date()) {
  const m = Math.max(1, Math.round((due.getTime() - now.getTime()) / 60000));
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d}d`;
  const mo = Math.round(d / 30);
  return mo < 12 ? `${mo}mo` : `${Math.round(d / 365)}y`;
}

const BUTTONS: { r: Grade; key: "en.again" | "en.hard" | "en.good" | "en.easy"; cls: string }[] = [
  { r: Rating.Again, key: "en.again", cls: "bg-red-500/15 text-red-600 hover:bg-red-500/25 dark:text-red-400" },
  { r: Rating.Hard, key: "en.hard", cls: "bg-amber-500/15 text-amber-700 hover:bg-amber-500/25 dark:text-amber-400" },
  { r: Rating.Good, key: "en.good", cls: "bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-400" },
  { r: Rating.Easy, key: "en.easy", cls: "bg-sky-500/15 text-sky-700 hover:bg-sky-500/25 dark:text-sky-400" },
];

export function ReviewPage() {
  const t = useT();
  const loc = useDateLocale();
  const cards = useRows("flashcards");
  const reviews = useRows("flashcard_reviews");
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [done, setDone] = useState(0);
  const started = useRef<Date | null>(null);
  const reviewed = useRef(0);

  const queue = useMemo(() => {
    if (!cards || !reviews) return null;
    const today = toDateKey();
    const newSeen = reviews.filter((r) => r.state === 0 && toDateKey(new Date(r.reviewed_at)) === today).length;
    return reviewQueue(cards, new Date(), newSeen);
    // `done` re-evaluates the queue after each answer so "Again" cards come back when due
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, reviews, done]);

  // study time is logged when the learner leaves the review screen
  useEffect(
    () => () => {
      if (started.current && reviewed.current > 0) {
        const mins = (Date.now() - started.current.getTime()) / 60000;
        logEnglishMinutes(Math.max(1, mins), "flashcards", "en_review", null).then(notifyXp).catch(() => {});
      }
    },
    [],
  );

  if (!queue || !cards) return <Skeleton className="h-96 rounded-3xl" />;
  const card = queue[0];

  async function rate(c: Flashcard, r: Grade) {
    if (busy) return;
    setBusy(true);
    setFlipped(false);
    try {
      started.current ??= new Date();
      const res = await reviewCard(c, r);
      reviewed.current++;
      notifyXp(res.gained);
      setDone((d) => d + 1);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setBusy(false);
    }
  }

  const preview = card ? previewIntervals(card) : null;
  const deck = [...cards].sort((a, b) => a.due.localeCompare(b.due));

  return (
    <div className="space-y-4">
      <EnglishTabs />
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {card ? (
            <Card className="space-y-4 p-6">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span data-testid="queue-left">{queue.length}</span>
                {card.state === 0 && <span className="rounded-full bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-600">{t("en.newCard")}</span>}
              </div>
              <div className="min-h-40 space-y-2 text-center">
                <p className="text-3xl font-bold" data-testid="card-front">
                  {card.front}
                </p>
                {card.ipa && <p className="text-muted-foreground">{card.ipa}</p>}
                <SpeakButton text={card.front} />
                {flipped && (
                  <div className="mt-4 space-y-2 border-t border-border pt-4">
                    <p className="text-lg" data-testid="card-back">
                      {card.back}
                    </p>
                    {card.example && <p className="text-sm italic text-muted-foreground">{card.example}</p>}
                  </div>
                )}
              </div>
              {!flipped ? (
                <Button className="w-full" size="lg" disabled={busy} onClick={() => setFlipped(true)}>
                  {t("en.showAnswer")}
                </Button>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {BUTTONS.map((b) => (
                    <button key={b.r} disabled={busy} onClick={() => rate(card, b.r)} className={cn("rounded-2xl px-2 py-3 text-sm font-semibold transition disabled:opacity-50", b.cls)}>
                      {t(b.key)}
                      <span className="block text-[11px] font-normal opacity-80">{preview && fmtInterval(preview[b.r as 1 | 2 | 3 | 4])}</span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          ) : (
            <EmptyState icon={<Layers />} text={done > 0 ? t("en.sessionDone") : t("en.noDue")} className="min-h-60" />
          )}
        </div>

        <BentoCard
          className="lg:col-span-5"
          title={`${t("en.deck")} · ${t("en.cardsTotal", { n: cards.length })}`}
          icon={<Layers />}
          action={
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              <Plus /> {t("en.customCard")}
            </Button>
          }
        >
          {deck.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("en.noDue")}</p>
          ) : (
            <ul className="max-h-[28rem] space-y-1 overflow-y-auto">
              {deck.map((c) => (
                <li key={c.id} className="group flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-muted">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.front}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {c.state === 0 ? t("en.newCard") : t("en.nextDue", { d: format(new Date(c.due), "d MMM HH:mm", { locale: loc }) })}
                    </span>
                  </span>
                  <Button variant="ghost" size="icon-sm" aria-label={t("common.delete")} onClick={() => deleteCard(c.id)}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </BentoCard>
      </div>
      <Dialog open={adding} onOpenChange={setAdding} title={t("en.customCard")}>
        <CustomCardForm onDone={() => setAdding(false)} />
      </Dialog>
    </div>
  );
}

function CustomCardForm({ onDone }: { onDone: () => void }) {
  const t = useT();
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [example, setExample] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!front.trim() || !back.trim()) return;
        await addCustomCard(front, back, example);
        onDone();
      }}
    >
      <Field label={t("en.front")}>
        <Input value={front} onChange={(e) => setFront(e.target.value)} required maxLength={300} />
      </Field>
      <Field label={t("en.back")}>
        <Input value={back} onChange={(e) => setBack(e.target.value)} required />
      </Field>
      <Field label={t("en.example")}>
        <Textarea value={example} onChange={(e) => setExample(e.target.value)} />
      </Field>
      <Button type="submit" className="w-full" disabled={!front.trim() || !back.trim()}>
        {t("common.save")}
      </Button>
    </form>
  );
}
