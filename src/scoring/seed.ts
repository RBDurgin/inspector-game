// Pure, deterministic defect seeding: a seed and a difficulty pick which candidate defects are active this run.
import type { LevelDef } from '../world/levelTypes';
import type { CandidateDefect } from '../world/levelTypes';
import type { PropOverrides } from '../inspection/props';
import { getViolation } from '../data/codebook';

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];

export interface DifficultyPreset {
  label: string;
  /** One line for the title screen. */
  blurb: string;
  /** Defect count range (inclusive) when the house isn't clean. */
  min: number;
  max: number;
  /** Chance the house is fully compliant, so PASS is the right call. */
  cleanChance: number;
  /**
   * How likely an item's tool-only defects are picked, relative to visual ones (weight 1). Below 1 favors defects
   * you can see; above 1 favors ones you need the tape, tester, level, or flashlight to find.
   */
  toolWeight: number;
}

export const DIFFICULTY_PRESETS: Record<Difficulty, DifficultyPreset> = {
  easy: {
    label: 'Easy',
    blurb: 'A careful contractor. Mostly defects you can spot by eye.',
    min: 2,
    max: 3,
    cleanChance: 0.08,
    toolWeight: 0.35,
  },
  normal: {
    label: 'Normal',
    blurb: 'A typical job. Bring your tools.',
    min: 3,
    max: 5,
    cleanChance: 0.06,
    toolWeight: 1,
  },
  hard: {
    label: 'Hard',
    blurb: 'The lowest bidder. Lots of defects, mostly hidden.',
    min: 5,
    max: 8,
    cleanChance: 0.04,
    toolWeight: 2.5,
  },
};

/** The preset fields a site may adjust; labels and the clean chance stay shared. */
export type PresetTuning = Partial<Pick<DifficultyPreset, 'min' | 'max' | 'toolWeight'>>;

/** A difficulty's preset with the site's tuning applied. */
export function presetFor(level: Pick<LevelDef, 'tuning'>, difficulty: Difficulty): DifficultyPreset {
  return { ...DIFFICULTY_PRESETS[difficulty], ...level.tuning?.[difficulty] };
}

/** The weight of one candidate under a preset: visual defects weigh 1, tool-detected ones `toolWeight`. */
export function candidateWeight(c: CandidateDefect, preset: DifficultyPreset): number {
  const detection = getViolation(c.violation)?.detection ?? 'visual';
  return detection === 'visual' ? 1 : preset.toolWeight;
}

/** Picks an index from `weights` with one rng draw. */
export function weightedIndex(weights: readonly number[], r: number): number {
  const total = weights.reduce((a, w) => a + w, 0);
  let x = r * total;
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i]!;
    if (x < 0) return i;
  }
  return weights.length - 1;
}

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

/** Mixes a run seed with a salt into an independent stream seed. */
export function streamSeed(seed: number, salt: number): number {
  let h = Math.imul((seed ^ salt) >>> 0, 0x9e3779b1) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}

/** Seeds the title screen offers: short enough to read aloud. */
export const MAX_RANDOM_SEED = 999_999;

export function randomSeed(random: () => number = Math.random): number {
  return 1 + Math.floor(random() * MAX_RANDOM_SEED);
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
 * Activates defects for one run: at most one per item, chosen from each item's `candidateDefects` (weighted by
 * the site's preset's `toolWeight`). The same
 * level, seed, and difficulty always give the same result. Returned in level order.
 */
export function rollDefects(level: LevelDef, seed: number, difficulty: Difficulty): ActiveDefect[] {
  const rng = mulberry32(seed);
  const preset = presetFor(level, difficulty);
  const eligible = level.inspectables.filter((d) => (d.candidateDefects?.length ?? 0) > 0);
  if (rng() < preset.cleanChance) return [];
  const span = preset.max - preset.min + 1;
  const count = Math.min(eligible.length, preset.min + Math.floor(rng() * span));

  // Weighted sampling without replacement (Efraimidis–Spirakis): each item draws key = r^(1/w) and the
  // `count` largest keys win. An item weighs the mean of its candidates' weights, so on hard the items that can
  // hide a tool-only defect are picked more often.
  const keyed = eligible.map((def, i) => {
    const ws = def.candidateDefects!.map((c) => candidateWeight(c, preset));
    const w = ws.reduce((a, x) => a + x, 0) / ws.length;
    return { i, key: rng() ** (1 / w) };
  });
  keyed.sort((a, b) => b.key - a.key || a.i - b.i);
  const picked = new Set(keyed.slice(0, count).map((k) => k.i));

  const out: ActiveDefect[] = [];
  eligible.forEach((def, i) => {
    if (!picked.has(i)) return;
    const cands = def.candidateDefects!;
    const c = cands[weightedIndex(cands.map((x) => candidateWeight(x, preset)), rng())]!;
    out.push({ itemId: def.id, violation: c.violation, apply: { ...c.apply } });
  });
  return out;
}

/** The prop overrides per item for `resolveFixture`. */
export function defectOverrides(defects: readonly ActiveDefect[]): Map<string, PropOverrides> {
  return new Map(defects.map((d) => [d.itemId, d.apply]));
}
