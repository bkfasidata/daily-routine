import Dexie, { type Table } from "dexie";
import type { OutboxEntry, TableMap } from "@/lib/types";

export interface MetaEntry {
  key: string;
  value: unknown;
}

/** Local IndexedDB mirror of the Supabase tables + an outbox of rows waiting to sync. */
export class LifeUpDB extends Dexie {
  profiles!: Table<TableMap["profiles"], string>;
  categories!: Table<TableMap["categories"], string>;
  tasks!: Table<TableMap["tasks"], string>;
  task_occurrences!: Table<TableMap["task_occurrences"], string>;
  time_logs!: Table<TableMap["time_logs"], string>;
  habits!: Table<TableMap["habits"], string>;
  habit_logs!: Table<TableMap["habit_logs"], string>;
  rest_days!: Table<TableMap["rest_days"], string>;
  goals!: Table<TableMap["goals"], string>;
  xp_events!: Table<TableMap["xp_events"], string>;
  user_achievements!: Table<TableMap["user_achievements"], string>;
  notes!: Table<TableMap["notes"], string>;
  note_folders!: Table<TableMap["note_folders"], string>;
  note_links!: Table<TableMap["note_links"], string>;
  attachments!: Table<TableMap["attachments"], string>;
  books!: Table<TableMap["books"], string>;
  reading_sessions!: Table<TableMap["reading_sessions"], string>;
  book_quotes!: Table<TableMap["book_quotes"], string>;
  book_notes!: Table<TableMap["book_notes"], string>;
  exercises!: Table<TableMap["exercises"], string>;
  workout_templates!: Table<TableMap["workout_templates"], string>;
  template_exercises!: Table<TableMap["template_exercises"], string>;
  workouts!: Table<TableMap["workouts"], string>;
  workout_sets!: Table<TableMap["workout_sets"], string>;
  personal_records!: Table<TableMap["personal_records"], string>;
  en_progress!: Table<TableMap["en_progress"], string>;
  en_attempts!: Table<TableMap["en_attempts"], string>;
  en_placement_results!: Table<TableMap["en_placement_results"], string>;
  flashcards!: Table<TableMap["flashcards"], string>;
  flashcard_reviews!: Table<TableMap["flashcard_reviews"], string>;
  en_podcast_feeds!: Table<TableMap["en_podcast_feeds"], string>;
  en_media!: Table<TableMap["en_media"], string>;
  en_tutor_chats!: Table<TableMap["en_tutor_chats"], string>;
  /** Attachment bytes cached on this device (not synced as rows; uploaded to Storage). */
  blobs!: Table<{ id: string; blob: Blob; uploaded: boolean }, string>;
  outbox!: Table<OutboxEntry, number>;
  meta!: Table<MetaEntry, string>;

  constructor(name = "lifeup") {
    super(name);
    this.version(1).stores({
      profiles: "id, user_id",
      categories: "id, user_id, sort_order",
      tasks: "id, user_id, start_at, due_date, status, category_id",
      task_occurrences: "id, user_id, task_id, occurrence_date, [task_id+occurrence_date]",
      time_logs: "id, user_id, log_date, activity",
      habits: "id, user_id, sort_order",
      habit_logs: "id, user_id, habit_id, log_date, [habit_id+log_date]",
      rest_days: "id, user_id, date",
      goals: "id, user_id, period",
      xp_events: "id, user_id, event_date, event_type",
      user_achievements: "id, user_id, code",
      outbox: "++seq, table, row_id",
      meta: "key",
    });
    this.version(2).stores({ notes: "id, user_id, is_pinned" });
    this.version(3)
      .stores({
        notes: "id, user_id, is_pinned, folder_id",
        note_folders: "id, user_id",
        note_links: "id, user_id, note_id, target_id",
        attachments: "id, user_id, note_id",
        books: "id, user_id, status",
        reading_sessions: "id, user_id, book_id, session_date",
        book_quotes: "id, user_id, book_id",
        book_notes: "id, user_id, book_id",
        blobs: "id",
      })
      .upgrade((tx) =>
        tx
          .table("notes")
          .toCollection()
          .modify((n: { tags?: string[] }) => {
            if (!n.tags) n.tags = [];
          }),
      );
    this.version(4).stores({
      exercises: "id, user_id",
      workout_templates: "id, user_id",
      template_exercises: "id, user_id, template_id",
      workouts: "id, user_id, workout_date",
      workout_sets: "id, user_id, workout_id, exercise_id",
      personal_records: "id, user_id, exercise_id",
    });
    this.version(5).stores({
      en_progress: "id, user_id, lesson_id",
      en_attempts: "id, user_id, lesson_id",
      en_placement_results: "id, user_id",
      flashcards: "id, user_id, due, word_id",
      flashcard_reviews: "id, user_id, flashcard_id",
    });
    this.version(6).stores({
      en_podcast_feeds: "id, user_id",
      en_media: "id, user_id, kind",
      en_tutor_chats: "id, user_id",
    });
  }
}

let _db: LifeUpDB | null = null;
export function getDB(): LifeUpDB {
  if (!_db) _db = new LifeUpDB();
  return _db;
}
/** Tests use a fresh database per run. */
export function setDB(db: LifeUpDB) {
  _db = db;
}
