// Row shapes mirror the Postgres tables in supabase/migrations (snake_case on purpose:
// the sync engine sends rows as-is).

export interface BaseRow {
  id: string;
  user_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type Locale = "vi" | "en";
export type ThemePref = "light" | "dark" | "system";

export interface Profile extends BaseRow {
  display_name: string | null;
  avatar_url: string | null;
  locale: Locale;
  theme: ThemePref;
  timezone: string;
  week_start: number;
  daily_goal_minutes: number;
  cefr_level: string | null;
  xp_overrides: Record<string, number>;
}

export type CategoryKind = "personal" | "work" | "study" | "health" | "custom";
export interface Category extends BaseRow {
  name: string;
  color: string;
  icon: string | null;
  kind: CategoryKind;
  sort_order: number;
}

export type Priority = 1 | 2 | 3 | 4;
export interface Task extends BaseRow {
  title: string;
  description: string | null;
  category_id: string | null;
  priority: Priority;
  status: "todo" | "done";
  due_date: string | null; // yyyy-MM-dd
  start_at: string | null; // ISO
  end_at: string | null;
  all_day: boolean;
  rrule: string | null; // e.g. FREQ=WEEKLY;BYDAY=MO,WE
  reminder_minutes: number | null;
  completed_at: string | null;
  google_event_id: string | null;
}

export interface TaskOccurrence extends BaseRow {
  task_id: string;
  occurrence_date: string;
  status: "todo" | "done";
  completed_at: string | null;
}

export type Activity = "gym" | "reading" | "english" | "work" | "study" | "other";
export interface TimeLog extends BaseRow {
  activity: Activity;
  category_id: string | null;
  log_date: string;
  minutes: number;
  note: string | null;
  source_type: string | null;
  source_id: string | null;
}

export type FrequencyType = "daily" | "weekdays" | "times_per_week";
export interface Habit extends BaseRow {
  name: string;
  icon: string;
  color: string;
  goal_type: "check" | "quantity";
  target_value: number;
  unit: string | null;
  track: "gym" | "reading" | "english" | null;
  frequency_type: FrequencyType;
  frequency_days: number[]; // 0=Sun..6=Sat
  times_per_week: number | null;
  reminder_time: string | null; // HH:mm
  start_date: string;
  archived: boolean;
  sort_order: number;
}

export type HabitLogStatus = "done" | "partial" | "skipped" | "rest";
export interface HabitLog extends BaseRow {
  habit_id: string;
  log_date: string;
  value: number;
  status: HabitLogStatus;
}

export interface RestDay extends BaseRow {
  date: string;
  reason: string | null;
}

export type GoalPeriod = "week" | "month" | "year";
export type GoalMetric =
  | "xp"
  | "tasks_done"
  | "habit_checkins"
  | "minutes_gym"
  | "minutes_reading"
  | "minutes_english"
  | "books_finished"
  | "pages_read"
  | "words_learned"
  | "lessons_done";
export interface Goal extends BaseRow {
  title: string;
  period: GoalPeriod;
  metric: GoalMetric;
  target: number;
}

export interface XpEvent extends BaseRow {
  event_type: string;
  source_id: string;
  event_date: string;
  xp: number;
  meta: Record<string, unknown> | null;
}

export interface Note extends BaseRow {
  title: string;
  content_md: string;
  folder_id: string | null;
  is_pinned: boolean;
  is_quick: boolean;
  tags: string[];
}

export interface NoteFolder extends BaseRow {
  name: string;
  color: string | null;
  sort_order: number;
}

export type LinkTarget = "task" | "book" | "lesson";
export interface NoteLink extends BaseRow {
  note_id: string;
  target_type: LinkTarget;
  target_id: string;
}

export interface Attachment extends BaseRow {
  note_id: string | null;
  name: string;
  mime: string;
  size: number;
  kind: "image" | "audio" | "file";
  storage_path: string | null;
}

export type BookStatus = "want" | "reading" | "read";
export interface Book extends BaseRow {
  title: string;
  authors: string | null;
  isbn: string | null;
  ol_key: string | null;
  cover_url: string | null;
  total_pages: number | null;
  current_page: number;
  status: BookStatus;
  rating: number | null;
  review: string | null;
  started_at: string | null;
  finished_at: string | null;
}

export interface ReadingSession extends BaseRow {
  book_id: string;
  session_date: string;
  start_page: number;
  end_page: number;
  pages: number;
  minutes: number;
}

export interface BookQuote extends BaseRow {
  book_id: string;
  text: string;
  page: number | null;
  note: string | null;
}

export interface BookNote extends BaseRow {
  book_id: string;
  chapter: string;
  content_md: string;
}

export type MuscleGroup = "chest" | "back" | "shoulders" | "biceps" | "triceps" | "forearms" | "abs" | "quads" | "hamstrings" | "glutes" | "calves" | "cardio";
export type Equipment = "barbell" | "dumbbell" | "machine" | "cable" | "bodyweight" | "kettlebell" | "band" | "other";
export interface Exercise extends BaseRow {
  name: string;
  muscle_group: MuscleGroup;
  secondary_muscles: MuscleGroup[];
  equipment: Equipment;
  image_url: string | null;
  instructions: string | null;
  is_custom: boolean;
}

export interface WorkoutTemplate extends BaseRow {
  name: string;
  weekdays: number[]; // 0 = Sunday
  color: string;
  notes: string | null;
  sort_order: number;
}

export interface TemplateExercise extends BaseRow {
  template_id: string;
  exercise_id: string;
  sort_order: number;
  target_sets: number;
  target_reps: number;
  target_weight: number | null;
  rest_sec: number;
}

export interface Workout extends BaseRow {
  template_id: string | null;
  title: string;
  workout_date: string;
  started_at: string;
  ended_at: string | null;
  notes: string | null;
}

export interface WorkoutSet extends BaseRow {
  workout_id: string;
  exercise_id: string;
  exercise_order: number;
  set_no: number;
  reps: number;
  weight_kg: number;
  rest_sec: number;
  rpe: number | null;
  done: boolean;
  completed_at: string | null;
}

export type PrType = "max_weight" | "est_1rm" | "max_reps" | "max_volume";
export interface PersonalRecord extends BaseRow {
  exercise_id: string;
  type: PrType;
  value: number;
  achieved_at: string;
  set_id: string | null;
  workout_id: string | null;
}

export type CefrLevel = "B1" | "B2" | "C1" | "C2";
export interface EnProgress extends BaseRow {
  lesson_id: string;
  status: "started" | "completed";
  best_score: number;
  last_score: number;
  attempts: number;
  completed_at: string | null;
}
export interface EnAttempt extends BaseRow {
  lesson_id: string;
  exercise_id: string;
  exercise_type: string;
  correct: boolean;
  score: number;
  answer: unknown;
}
export interface EnPlacementResult extends BaseRow {
  level: CefrLevel;
  correct: number;
  total: number;
  details: unknown;
  taken_at: string;
}
export type FlashSource = "vocab" | "lesson" | "manual" | "video" | "podcast" | "reading";
export interface Flashcard extends BaseRow {
  word_id: string | null;
  front: string;
  back: string;
  ipa: string | null;
  example: string | null;
  source_type: FlashSource;
  source_ref: string | null;
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number; // 0 new, 1 learning, 2 review, 3 relearning
  last_review: string | null;
}
export interface FlashcardReview extends BaseRow {
  flashcard_id: string;
  rating: number;
  state: number;
  reviewed_at: string;
  elapsed_days: number;
  scheduled_days: number;
}

export interface PodcastFeed extends BaseRow {
  url: string;
  title: string;
  image: string | null;
  description: string | null;
  last_fetched_at: string | null;
}
export type MediaKind = "video" | "episode";
export interface EnMedia extends BaseRow {
  kind: MediaKind;
  external_key: string;
  url: string;
  audio_url: string | null;
  feed_url: string | null;
  title: string;
  source: string | null;
  thumbnail: string | null;
  published_at: string | null;
  duration_sec: number | null;
  position_sec: number;
  seconds_listened: number;
  transcript: string | null;
  notes: string | null;
  level: CefrLevel | "A2" | null;
  status: "saved" | "in_progress" | "done";
  done_at: string | null;
}
export interface TutorCorrection {
  wrong: string;
  right: string;
  note: string;
}
export interface TutorMessage {
  role: "user" | "assistant";
  content: string;
  at: string;
  corrections?: TutorCorrection[];
}
export interface TutorChat extends BaseRow {
  title: string;
  scenario: string;
  level: CefrLevel | "A2" | null;
  messages: TutorMessage[];
}

export interface UserAchievement extends BaseRow {
  code: string;
  achieved_at: string;
}

export interface TableMap {
  profiles: Profile;
  categories: Category;
  tasks: Task;
  task_occurrences: TaskOccurrence;
  time_logs: TimeLog;
  habits: Habit;
  habit_logs: HabitLog;
  rest_days: RestDay;
  goals: Goal;
  xp_events: XpEvent;
  user_achievements: UserAchievement;
  notes: Note;
  note_folders: NoteFolder;
  note_links: NoteLink;
  attachments: Attachment;
  books: Book;
  reading_sessions: ReadingSession;
  book_quotes: BookQuote;
  book_notes: BookNote;
  exercises: Exercise;
  workout_templates: WorkoutTemplate;
  template_exercises: TemplateExercise;
  workouts: Workout;
  workout_sets: WorkoutSet;
  personal_records: PersonalRecord;
  en_progress: EnProgress;
  en_attempts: EnAttempt;
  en_placement_results: EnPlacementResult;
  flashcards: Flashcard;
  flashcard_reviews: FlashcardReview;
  en_podcast_feeds: PodcastFeed;
  en_media: EnMedia;
  en_tutor_chats: TutorChat;
}
export type TableName = keyof TableMap;
export const SYNC_TABLES: TableName[] = [
  "profiles",
  "categories",
  "tasks",
  "task_occurrences",
  "time_logs",
  "habits",
  "habit_logs",
  "rest_days",
  "goals",
  "xp_events",
  "user_achievements",
  "note_folders",
  "notes",
  "books",
  "note_links",
  "attachments",
  "reading_sessions",
  "book_quotes",
  "book_notes",
  "exercises",
  "workout_templates",
  "template_exercises",
  "workouts",
  "workout_sets",
  "personal_records",
  "en_progress",
  "en_attempts",
  "en_placement_results",
  "flashcards",
  "flashcard_reviews",
  "en_podcast_feeds",
  "en_media",
  "en_tutor_chats",
];

export interface OutboxEntry {
  seq?: number;
  table: TableName;
  row_id: string;
  queued_at: string;
}

export type NewRow<T extends BaseRow> = Omit<T, keyof BaseRow> & Partial<Pick<BaseRow, "id">>;
