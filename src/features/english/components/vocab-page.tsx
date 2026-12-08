"use client";
import { useMemo, useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/states";
import { useRows } from "@/lib/hooks/use-data";
import { useT } from "@/lib/i18n";
import { usePrefs } from "@/lib/stores";
import { cn } from "@/lib/utils";
import type { TopicId, Word } from "../content/types";
import { TOPICS, WORDS } from "../content/vocab";
import { stripAccents } from "../lib/grade";
import { addWordCard } from "../lib/english-service";
import { EnglishTabs, SpeakButton } from "./shared";

export function VocabPage() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const cards = useRows("flashcards");
  const [topic, setTopic] = useState<TopicId | "">("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Word | null>(null);
  const inDeck = useMemo(() => new Set((cards ?? []).map((c) => c.word_id).filter(Boolean)), [cards]);

  const list = useMemo(() => {
    const needle = stripAccents(q.trim().toLowerCase());
    return WORDS.filter((w) => (!topic || w.topic === topic) && (!needle || stripAccents(`${w.word} ${w.vi}`.toLowerCase()).includes(needle)));
  }, [topic, q]);

  return (
    <div className="space-y-4">
      <EnglishTabs />
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder={t("en.searchWords")} aria-label={t("en.searchWords")} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        <Chip active={!topic} onClick={() => setTopic("")}>
          {t("en.allTopics")}
        </Chip>
        {TOPICS.map((tp) => (
          <Chip key={tp.id} active={topic === tp.id} onClick={() => setTopic(tp.id)}>
            {tp.emoji} {locale === "vi" ? tp.vi : tp.en}
          </Chip>
        ))}
      </div>
      {list.length === 0 ? (
        <EmptyState icon={<Search />} text="—" />
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((w) => (
            <li key={w.id}>
              <button onClick={() => setOpen(w)} className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3 text-left transition hover:bg-muted">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted text-2xl">{w.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="font-semibold">{w.word}</span>
                    <span className="rounded bg-muted px-1.5 text-[10px] font-semibold">{w.cefr}</span>
                    {inDeck.has(w.id) && <Check className="size-3.5 text-emerald-500" aria-label={t("en.inDeck")} />}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {w.ipaUk} · {w.vi}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)} title={open?.word ?? ""}>
        {open && <WordDetail w={open} inDeck={inDeck.has(open.id)} />}
      </Dialog>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={cn("shrink-0 rounded-full border px-3 py-1.5 text-sm", active ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted")}>
      {children}
    </button>
  );
}

export function WordDetail({ w, inDeck }: { w: Word; inDeck: boolean }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const section = (label: string, items: string[]) =>
    items.length > 0 && (
      <div>
        <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{label}</p>
        <p className="text-sm">{items.join(" · ")}</p>
      </div>
    );
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="text-4xl">{w.emoji}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">
            {w.pos} · {w.cefr}
          </p>
          <p className="font-medium">{w.vi}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>UK {w.ipaUk}</span>
        <SpeakButton text={w.word} lang="en-GB" size="icon-sm" label="UK" />
        <span className="ml-2">US {w.ipaUs}</span>
        <SpeakButton text={w.word} lang="en-US" size="icon-sm" label="US" />
      </div>
      <p className="text-sm italic text-muted-foreground">{w.def}</p>
      <div>
        <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{t("en.examples")}</p>
        <ul className="space-y-1">
          {w.examples.map((e) => (
            <li key={e} className="flex items-center gap-2 text-sm">
              <span className="flex-1">{e}</span>
              <SpeakButton text={e} size="icon-sm" />
            </li>
          ))}
        </ul>
      </div>
      {section(t("en.collocations"), w.collocations)}
      {section(t("en.synonyms"), w.synonyms)}
      {section(t("en.antonyms"), w.antonyms)}
      {section(t("en.family"), w.family)}
      <Button
        className="w-full"
        variant={inDeck ? "outline" : "default"}
        disabled={inDeck || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await addWordCard(w.id, "vocab");
          } catch (e) {
            toast.error(String(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {inDeck ? <Check /> : <Plus />}
        {inDeck ? t("en.inDeck") : t("en.addCard")}
      </Button>
    </div>
  );
}
