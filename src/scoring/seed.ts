// Pure, deterministic defect seeding: a seed and a difficulty pick which candidate defects are active this run.
import type { LevelDef } from '../world/levelTypes';
import type { PropOverrides } from '../inspection/props';

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];

export interface DifficultyPreset {
  /** Defect count range (inclusive) when the house isn't clean. */
  min: number;
  max: number;
  /** Chance the house is fully compliant, so PASS is the right call. */
  cleanChance: number;
}

/** Placeholder tuning; M7 adjusts these. */
export const DIFFICULTY_PRESETS: Record<Difficulty, DifficultyPreset> = {
  easy: { min: 1, max: 2, cleanChance: 0.1 },
  normal: { min: 2, max: 4, cleanChance: 0.1 },
  hard: { min: 4, max: 6, cleanChance: 0.05 },
};

export interface ActiveDefect {
  itemId: string;
  violation: string;
  apply: PropOverrides;
}

/** mulberry32: a small, fast, seedable PRNG returning floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A seed from user text: a non-negative integer below 2^32, or null. */
export function parseSeed(text: string | null | undefined): number | null {
  if (text == null || !/^\d{1,10}$/.test(text.trim())) return null;
  const n = Number(text.trim());
  return n <= 0xffffffff ? n : null;
}

export function parseDifficulty(text: string | null | undefined): Difficulty | null {
  return DIFFICULTIES.find((d) => d === text) ?? null;
}

/**
 * Activates defects for one run: at most one per item, chosen from each item's `candidateDefects`. The same
 * level, seed, and difficulty always give the same result. Returned in level order.
 */
export function rollDefects(level: LevelDef, seed: number, difficulty: Difficulty): ActiveDefect[] {
  const rng = mulberry32(seed);
  const preset = DIFFICULTY_PRESETS[difficulty];
  const eligible = level.inspectables.filter((d) => (d.candidateDefects?.length ?? 0) > 0);
  if (rng() < preset.cleanChance) return [];
  const span = preset.max - preset.min + 1;
  const count = Math.min(eligible.length, preset.min + Math.floor(rng() * span));

  // Fisher–Yates shuffle, then take the first `count`.
  const order = eligible.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const picked = new Set(order.slice(0, count));

  const out: ActiveDefect[] = [];
  eligible.forEach((def, i) => {
    if (!picked.has(i)) return;
    const cands = def.candidateDefects!;
    const c = cands[Math.floor(rng() * cands.length)]!;
    out.push({ itemId: def.id, violation: c.violation, apply: { ...c.apply } });
  });
  return out;
}

/** The prop overrides per item for `resolveFixture`. */
export function defectOverrides(defects: readonly ActiveDefect[]): Map<string, PropOverrides> {
  return new Map(defects.map((d) => [d.itemId, d.apply]));
}
