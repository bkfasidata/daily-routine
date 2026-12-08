import type { EnProgress, FlashcardReview } from "@/lib/types";

/** A word counts as learned on the first day it was recalled (Good/Easy). */
export function wordsLearnedIn(reviews: FlashcardReview[], from: string, to: string): number {
  const first = new Map<string, string>();
  for (const r of reviews) {
    if (r.deleted_at || r.rating < 3) continue;
    const day = r.reviewed_at.slice(0, 10);
    const cur = first.get(r.flashcard_id);
    if (!cur || day < cur) first.set(r.flashcard_id, day);
  }
  let n = 0;
  for (const d of first.values()) if (d >= from && d <= to) n++;
  return n;
}

export function lessonsDoneIn(progress: EnProgress[], from: string, to: string): number {
  return progress.filter((p) => !p.deleted_at && p.status === "completed" && p.completed_at && p.completed_at.slice(0, 10) >= from && p.completed_at.slice(0, 10) <= to).length;
}
