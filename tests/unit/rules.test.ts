import { describe, expect, it } from "vitest";
import { applyCap, focusXp, levelFromXp, levelProgress, resolveRules, taskXp, xpForLevel } from "@/features/gamification/lib/rules";

describe("xp rules", () => {
  it("scales task XP by priority", () => {
    expect([1, 2, 3, 4].map((p) => taskXp(p))).toEqual([5, 10, 15, 20]);
  });
  it("gives 5 XP per full 10 minutes", () => {
    expect(focusXp(9)).toBe(0);
    expect(focusXp(25)).toBe(10);
  });
  it("applies the daily cap", () => {
    expect(applyCap(20, 190, 200)).toBe(10);
    expect(applyCap(20, 200, 200)).toBe(0);
    expect(applyCap(20, 999, null)).toBe(20);
  });
  it("computes levels from 50·n·(n−1)", () => {
    expect(xpForLevel(2)).toBe(100);
    expect(xpForLevel(10)).toBe(4500);
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(99)).toBe(1);
    expect(levelFromXp(100)).toBe(2);
    expect(levelFromXp(4499)).toBe(9);
    expect(levelFromXp(4500)).toBe(10);
    const p = levelProgress(150);
    expect(p).toMatchObject({ level: 2, into: 50, needed: 200 });
  });
  it("ignores invalid overrides", () => {
    const r = resolveRules({ habit_checkin: 15, task_done: -5, bogus: 3 });
    expect(r.habit_checkin.xp).toBe(15);
    expect(r.task_done.xp).toBe(10);
  });
});
