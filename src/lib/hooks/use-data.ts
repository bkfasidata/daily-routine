"use client";
import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { getDB } from "@/lib/db/db";
import { useSession } from "@/lib/stores";
import type { TableMap, TableName } from "@/lib/types";
import type { AppData } from "@/features/stats/lib/aggregate";

/** Live rows of one table for the signed-in (or local) user; undefined while loading. */
export function useRows<T extends TableName>(table: T): TableMap[T][] | undefined {
  const userId = useSession((s) => s.userId);
  return useLiveQuery(async () => {
    if (!userId) return [];
    const rows = await getDB().table<TableMap[T], string>(table).where("user_id").equals(userId).toArray();
    return rows.filter((r) => !r.deleted_at);
  }, [userId, table]);
}

export function useProfile() {
  const rows = useRows("profiles");
  return rows?.[0];
}

/** Everything the dashboard, quests and achievements compute from. */
export function useAppData(): AppData | undefined {
  const tasks = useRows("tasks");
  const occurrences = useRows("task_occurrences");
  const habits = useRows("habits");
  const habitLogs = useRows("habit_logs");
  const timeLogs = useRows("time_logs");
  const xpEvents = useRows("xp_events");
  const categories = useRows("categories");
  const goals = useRows("goals");
  const restDays = useRows("rest_days");
  const books = useRows("books");
  const readingSessions = useRows("reading_sessions");
  const flashcardReviews = useRows("flashcard_reviews");
  const enProgress = useRows("en_progress");
  return useMemo(() => {
    if (!tasks || !occurrences || !habits || !habitLogs || !timeLogs || !xpEvents || !categories || !goals || !restDays || !books || !readingSessions || !flashcardReviews || !enProgress) return undefined;
    return {
      tasks,
      occurrences,
      habits,
      habitLogs,
      timeLogs,
      xpEvents,
      categories: [...categories].sort((a, b) => a.sort_order - b.sort_order),
      goals,
      restDates: new Set(restDays.map((r) => r.date)),
      books,
      readingSessions,
      flashcardReviews,
      enProgress,
    };
  }, [tasks, occurrences, habits, habitLogs, timeLogs, xpEvents, categories, goals, restDays, books, readingSessions, flashcardReviews, enProgress]);
}
