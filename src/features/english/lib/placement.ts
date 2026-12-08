import type { CefrLevel } from "@/lib/types";
import type { PlacementItem } from "../content/types";

export const LEVELS: CefrLevel[] = ["B1", "B2", "C1", "C2"];
export const PLACEMENT_LENGTH = 12;

export interface PlacementState {
  /** current difficulty: index into LEVELS */
  at: number;
  answers: { id: string; level: CefrLevel; correct: boolean }[];
}

export const startPlacement = (): PlacementState => ({ at: 1, answers: [] }); // start at B2

/** Next item at the current difficulty; falls back to the nearest level with unused items. */
export function nextItem(state: PlacementState, bank: PlacementItem[]): PlacementItem | null {
  if (state.answers.length >= PLACEMENT_LENGTH) return null;
  const used = new Set(state.answers.map((a) => a.id));
  const order = [0, 1, -1, 2, -2, 3, -3].map((d) => state.at + d).filter((i) => i >= 0 && i < LEVELS.length);
  for (const i of order) {
    const item = bank.find((b) => b.level === LEVELS[i] && !used.has(b.id));
    if (item) return item;
  }
  return null;
}

/** Staircase: a right answer moves up one level, a wrong one moves down. */
export function answerPlacement(state: PlacementState, item: PlacementItem, choice: number): PlacementState {
  const correct = choice === item.answer;
  const at = Math.max(0, Math.min(LEVELS.length - 1, state.at + (correct ? 1 : -1)));
  return { at, answers: [...state.answers, { id: item.id, level: item.level, correct }] };
}

/**
 * Result: the highest level answered at least twice with ≥ 60% accuracy,
 * provided every lower level that was tested also reached 50%.
 */
export function placementResult(state: PlacementState): { level: CefrLevel; correct: number; total: number; byLevel: Record<CefrLevel, { right: number; total: number }> } {
  const byLevel = Object.fromEntries(LEVELS.map((l) => [l, { right: 0, total: 0 }])) as Record<CefrLevel, { right: number; total: number }>;
  for (const a of state.answers) {
    byLevel[a.level].total++;
    if (a.correct) byLevel[a.level].right++;
  }
  let level: CefrLevel = "B1";
  for (let i = 0; i < LEVELS.length; i++) {
    const s = byLevel[LEVELS[i]];
    const lowerOk = LEVELS.slice(0, i).every((l) => byLevel[l].total === 0 || byLevel[l].right / byLevel[l].total >= 0.5);
    if (s.total >= 2 && s.right / s.total >= 0.6 && lowerOk) level = LEVELS[i];
  }
  return { level, correct: state.answers.filter((a) => a.correct).length, total: state.answers.length, byLevel };
}
