import { beforeEach, describe, expect, it } from "vitest";
import { LifeUpDB, getDB, setDB } from "@/lib/db/db";
import { setCurrentUser } from "@/lib/db/repo";
import { addAttachment, addFolder, checklistProgress, createNote, deleteFolder, linkNote, matchNote, toggleChecklistItem } from "@/features/notes/lib/notes-service";

let n = 0;
beforeEach(() => {
  setDB(new LifeUpDB(`notes-${++n}`));
  setCurrentUser("u1");
});

describe("notes", () => {
  it("searches without accents, by tag with #", () => {
    const note = { title: "Họp dự án Robot", content_md: "Kiểm tra cảm biến", tags: ["automation"] };
    expect(matchNote(note, "hop robot")).toBe(true);
    expect(matchNote(note, "cam bien")).toBe(true);
    expect(matchNote(note, "#automation")).toBe(true);
    expect(matchNote(note, "#robot")).toBe(false);
    expect(matchNote(note, "plc")).toBe(false);
  });
  it("toggles checklist items", () => {
    const md = "- [ ] A\n- [x] B\n* [ ] C";
    expect(toggleChecklistItem(md, 0)).toBe("- [x] A\n- [x] B\n* [ ] C");
    expect(toggleChecklistItem(md, 1)).toBe("- [ ] A\n- [ ] B\n* [ ] C");
    expect(checklistProgress(md)).toEqual({ done: 1, total: 3 });
  });
  it("normalizes tags, keeps notes when a folder is deleted, links idempotently", async () => {
    const f = await addFolder("Công việc");
    const note = await createNote({ title: "x", content_md: "", folder_id: f.id, tags: ["#Robot Arm", "plc"] });
    expect(note.tags).toEqual(["robot-arm", "plc"]);
    await deleteFolder(f.id);
    expect((await getDB().notes.get(note.id))!.folder_id).toBeNull();
    const a = await linkNote(note.id, "task", "11111111-1111-1111-1111-111111111111");
    const b = await linkNote(note.id, "task", "11111111-1111-1111-1111-111111111111");
    expect(a!.id).toBe(b!.id);
    expect(await getDB().note_links.count()).toBe(1);
  });
  it("stores attachment bytes locally and rejects files over 25 MB", async () => {
    const note = await createNote({ title: "x", content_md: "" });
    const row = await addAttachment(note.id, new Blob(["hello"], { type: "text/plain" }), "a.txt");
    expect(row.kind).toBe("file");
    expect(await getDB().blobs.get(row.id)).toBeTruthy();
    const big = { size: 26 * 1024 * 1024, type: "image/png" } as Blob;
    await expect(addAttachment(note.id, big, "big.png")).rejects.toThrow("tooLarge");
  });
});
