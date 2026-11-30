// Pure, seeded rolls for the contractor: whether (and when, and for how much) they offer a bribe, and which item
// they try to steer the inspector away from. Each uses its own rng stream so it never shifts the defect roll.
import { mulberry32 } from '../scoring/seed';
import type { BribeOffer } from './types';

/** Mixes a run seed with a salt into an independent stream seed. */
export function streamSeed(seed: number, salt: number): number {
  let h = Math.imul((seed ^ salt) >>> 0, 0x9e3779b1) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}

const BRIBE_SALT = 0xb1be;
const DEFLECT_SALT = 0xdef1;

export const BRIBE = {
  /** Chance on a clean house: rare, so an envelope isn't proof of a defect. */
  cleanChance: 0.04,
  base: 0.15,
  perDefect: 0.1,
  maxChance: 0.8,
  /** Offered once this fraction of the items is tagged ("late in the run"). */
  minProgress: 0.4,
  maxProgress: 0.7,
  /** Dollars: base + perDefect × defects, then scaled by 0.8–1.4 and rounded to $50. */
  amountBase: 200,
  amountPerDefect: 100,
} as const;

/**
 * Chance the contractor offers a bribe: more defects, more to hide. `greed` scales it per contractor; the result
 * stays within [0, maxChance].
 */
export function bribeChance(defectCount: number, greed = 1): number {
  const raw = defectCount === 0 ? BRIBE.cleanChance : BRIBE.base + BRIBE.perDefect * defectCount;
  return Math.min(BRIBE.maxChance, Math.max(0, raw * greed));
}

/** The run's bribe, or null if the contractor plays it straight. Same seed and defect count, same result. */
export function rollBribe(seed: number, defectCount: number, greed = 1): BribeOffer | null {
  const rng = mulberry32(streamSeed(seed, BRIBE_SALT));
  if (rng() >= bribeChance(defectCount, greed)) return null;
  const raw = (BRIBE.amountBase + BRIBE.amountPerDefect * defectCount) * (0.8 + 0.6 * rng());
  const amount = Math.max(50, Math.round(raw / 50) * 50);
  const atProgress = BRIBE.minProgress + (BRIBE.maxProgress - BRIBE.minProgress) * rng();
  return { amount, atProgress: Math.round(atProgress * 100) / 100 };
}

/**
 * The item the contractor waves the inspector away from ("don't bother with the panel"). With chance `honesty`
 * it's a real defect (a nervous tell); otherwise it's a compliant item they're merely proud of. Falls back to
 * whichever kind exists. Returns an item id, or null if there are no items.
 */
export function rollDeflection(
  seed: number,
  itemIds: readonly string[],
  defective: ReadonlySet<string>,
  honesty: number,
): string | null {
  const rng = mulberry32(streamSeed(seed, DEFLECT_SALT));
  const bad = itemIds.filter((id) => defective.has(id));
  const good = itemIds.filter((id) => !defective.has(id));
  const tell = rng() < honesty;
  const pool = (tell ? bad : good).length > 0 ? (tell ? bad : good) : tell ? good : bad;
  if (pool.length === 0) return null;
  return pool[Math.floor(rng() * pool.length)]!;
}
