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
