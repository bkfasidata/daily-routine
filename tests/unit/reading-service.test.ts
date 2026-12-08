import { beforeEach, describe, expect, it } from "vitest";
import { LifeUpDB, getDB, setDB } from "@/lib/db/db";
import { setCurrentUser } from "@/lib/db/repo";
import { addBook, deleteSession, logReading, setBookStatus } from "@/features/reading/lib/reading-service";

let n = 0;
beforeEach(() => {
  setDB(new LifeUpDB(`reading-${++n}`));
  setCurrentUser("u1");
});
const liveXp = async () => (await getDB().xp_events.toArray()).filter((e) => !e.deleted_at).reduce((s, e) => s + e.xp, 0);

describe("reading service", () => {
  it("logs sessions, counts reading minutes, finishes the book once", async () => {
    const book = await addBook({ title: "Clean Code", total_pages: 100 });
    const r1 = await logReading(book, 40, 30, "2026-12-08");
    expect(r1.session.pages).toBe(40);
    expect(r1.gained).toBe(15); // 30 min → 15 focus XP
    let b = (await getDB().books.get(book.id))!;
    expect(b.status).toBe("reading");
    expect(b.current_page).toBe(40);
    expect((await getDB().time_logs.toArray())[0]).toMatchObject({ activity: "reading", minutes: 30 });

    const r2 = await logReading(b, 100, 0, "2026-12-08");
    expect(r2.finished).toBe(true);
    b = (await getDB().books.get(book.id))!;
    expect(b.status).toBe("read");
    expect(await liveXp()).toBe(115);
    expect(await setBookStatus(b, "read")).toBe(0); // no double XP
    expect(await setBookStatus(b, "reading")).toBe(-100);
    expect(await setBookStatus({ ...b, status: "reading" }, "read")).toBe(100);
    expect(await liveXp()).toBe(115);
  });
  it("rapid status switches (stale book objects) never lose or double XP", async () => {
    const book = await addBook({ title: "Deep Work", total_pages: 50, status: "reading" });
    await Promise.all([setBookStatus(book, "read"), setBookStatus(book, "reading"), setBookStatus(book, "read"), setBookStatus(book, "read")]);
    expect((await getDB().books.get(book.id))!.status).toBe("read");
    expect(await liveXp()).toBe(100);
    await Promise.all([setBookStatus(book, "want"), setBookStatus(book, "read"), setBookStatus(book, "reading")]);
    expect(await liveXp()).toBe(0);
  });
  it("rejects pages beyond the book and undoes a session's minutes", async () => {
    const book = await addBook({ title: "B", total_pages: 50 });
    await expect(logReading(book, 60, 10)).rejects.toThrow("invalidPage");
    const r = await logReading(book, 10, 20, "2026-12-08");
    await deleteSession(r.session.id);
    expect(await liveXp()).toBe(0);
    expect((await getDB().time_logs.toArray()).every((l) => l.deleted_at)).toBe(true);
  });
});
