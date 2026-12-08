import { beforeEach, describe, expect, it } from "vitest";
import { LifeUpDB, getDB, setDB } from "@/lib/db/db";
import { LOCAL_USER, insert, setCurrentUser, update } from "@/lib/db/repo";
import { adoptLocalData, pullChanges, pushOutbox } from "@/lib/sync/engine";
import { ensureBootstrap } from "@/features/core/services";
import { createTask } from "@/features/tasks/lib/task-service";
import type { SupabaseClient } from "@supabase/supabase-js";

let n = 0;
beforeEach(() => {
  setDB(new LifeUpDB(`sync-${++n}`));
});

/** Minimal in-memory stand-in for the parts of supabase-js the engine uses. */
function fakeSupabase() {
  const tables = new Map<string, Map<string, Record<string, unknown>>>();
  let clock = Date.parse("2026-12-08T00:00:00Z");
  const sb = {
    from(table: string) {
      if (!tables.has(table)) tables.set(table, new Map());
      const t = tables.get(table)!;
      return {
        upsert(rows: Record<string, unknown>[]) {
          for (const r of rows) t.set(r.id as string, { ...r, updated_at: new Date((clock += 1000)).toISOString() });
          return Promise.resolve({ error: null });
        },
        select() {
          const q: { uid?: string; gt?: string; limit?: number } = {};
          const chain = {
            eq: (_c: string, v: string) => ((q.uid = v), chain),
            gt: (_c: string, v: string) => ((q.gt = v), chain),
            order: () => chain,
            limit: (l: number) => {
              q.limit = l;
              const data = [...t.values()]
                .filter((r) => r.user_id === q.uid && (r.updated_at as string) > q.gt!)
                .sort((a, b) => (a.updated_at as string).localeCompare(b.updated_at as string))
                .slice(0, l);
              return Promise.resolve({ data, error: null });
            },
          };
          return chain;
        },
      };
    },
  };
  return { sb: sb as unknown as SupabaseClient, tables };
}

describe("sync engine", () => {
  it("pushes queued rows and clears the outbox; edits collapse into one row", async () => {
    setCurrentUser("u1");
    const t = await createTask({ title: "A" });
    await update("tasks", t.id, { title: "B" });
    const { sb, tables } = fakeSupabase();
    expect(await pushOutbox(sb)).toBe(1);
    expect(tables.get("tasks")!.get(t.id)!.title).toBe("B");
    expect(await getDB().outbox.count()).toBe(0);
  });

  it("pulls rows from another device but keeps unsent local edits", async () => {
    setCurrentUser("u1");
    const { sb, tables } = fakeSupabase();
    await sb.from("tasks").upsert([{ id: "r1", user_id: "u1", title: "remote", deleted_at: null }]);
    await sb.from("tasks").upsert([{ id: "r2", user_id: "u1", title: "remote2", deleted_at: null }]);
    await insert("tasks", { id: "r2", title: "local edit" } as never);
    expect(await pullChanges(sb, "u1")).toBe(1);
    expect((await getDB().tasks.get("r1"))!.title).toBe("remote");
    expect((await getDB().tasks.get("r2"))!.title).toBe("local edit");
    expect(tables.get("tasks")!.size).toBe(2);
  });

  it("does not push local-only rows; adopting them on sign-in remaps ids and references", async () => {
    setCurrentUser(LOCAL_USER);
    await ensureBootstrap("vi");
    const cats = await getDB().categories.toArray();
    const work = cats.find((c) => c.kind === "work")!;
    const t = await createTask({ title: "Họp", category_id: work.id });
    const { sb, tables } = fakeSupabase();
    expect(await pushOutbox(sb)).toBe(0);

    await adoptLocalData("u9");
    setCurrentUser("u9");
    const newWork = (await getDB().categories.toArray()).find((c) => c.kind === "work")!;
    expect(newWork.id).not.toBe(work.id);
    expect(newWork.user_id).toBe("u9");
    expect((await getDB().tasks.get(t.id))!.category_id).toBe(newWork.id);
    expect(await pushOutbox(sb)).toBeGreaterThanOrEqual(6); // profile + 4 categories + task
    expect(tables.get("profiles")!.has("u9")).toBe(true);
  });
});
