// Pure: follow-up visits. A career house you correctly failed comes back for a re-inspection: the contractor
// claims every defect you cited is fixed. Some claims are true, some fixes never happened, and some were botched
// into a different defect. What you missed or cited wrong was never touched. Everything is re-derived from the
// house's seed and the list of claims per visit, so nothing but those lists needs saving.
import type { LevelDef } from '../world/levelTypes';
import type { ItemResult, Verdict } from '../scoring/scoring';
import { mulberry32, rollDefects, streamSeed, type ActiveDefect } from '../scoring/seed';
import type { Run } from '../core/runSetup';

/** What a follow-up visit remembers: the job it follows up and the items claimed fixed before each visit. */
export interface Revisit {
  /** The job number of the first visit. */
  fromJob: number;
  /** `claims[k]`: item ids the contractor claimed to fix after visit k + 1, in level order. Never empty. */
  claims: string[][];
}

/** The last visit a house can get: the first inspection plus two follow-ups. */
export const MAX_VISITS = 3;

/** A follow-up pays this share of the visit before it (rounded to $10). */
export const REINSPECT_PAY = 0.6;

export const FIX = {
  /** Chance a claimed fix is real: base + perHonesty × the contractor's honesty. */
  base: 0.35,
  perHonesty: 0.5,
  /** When a claimed fix isn't real, the chance it was botched into another defect (when the item has one). */
  botch: 0.35,
} as const;

const FIX_SALT = 0xf1c5;
const ROLL_SALT = 0x7e5;

export type ClaimOutcome = 'fixed' | 'untouched' | 'botched';

/** What really happened to one claimed fix. */
export interface ClaimResult {
  itemId: string;
  outcome: ClaimOutcome;
  /** The violation before the claimed fix. */
  before: string;
  /** The violation now: null when fixed, the same when untouched, another when botched. */
  after: string | null;
}

/** Which visit this is: 1 for a first inspection. */
export function visitOf(revisit: Revisit | null): number {
  return (revisit?.claims.length ?? 0) + 1;
}

/** Chance a claimed fix is real for a contractor of this honesty. */
export function fixChance(honesty: number): number {
  return Math.min(1, Math.max(0, FIX.base + FIX.perHonesty * honesty));
}

/** The fee for the follow-up of a visit that paid `pay`. */
export function followUpPay(pay: number): number {
  return Math.round((pay * REINSPECT_PAY) / 10) * 10;
}

/** The seed for the contractor's rolls (bribe, deflection): a follow-up gets fresh odds. */
export function rollSeedFor(seed: number, revisit: Revisit | null): number {
  const visit = visitOf(revisit);
  return visit === 1 ? seed : streamSeed(seed, ROLL_SALT + visit);
}

/** What the inspection found, as a follow-up needs it. */
export interface VisitResult {
  verdict: Verdict;
  correctVerdict: Verdict;
  items: readonly Pick<ItemResult, 'id' | 'outcome'>[];
}

/**
 * The claims after a visit: the items cited correctly, if the house was rightly failed and another visit is
 * allowed. Null means no follow-up (a PASS, a wrong FAIL, the last visit, or nothing cited correctly, which
 * leaves the contractor nothing to claim).
 */
export function claimsAfter(result: VisitResult, revisit: Revisit | null): string[] | null {
  if (result.verdict !== 'fail' || result.correctVerdict !== 'fail') return null;
  if (visitOf(revisit) >= MAX_VISITS) return null;
  const cited = result.items.filter((i) => i.outcome === 'correct').map((i) => i.id);
  return cited.length > 0 ? cited : null;
}

/** The house on this visit: its defects, and what happened to the claims made since the last visit. */
export interface House {
  defects: ActiveDefect[];
  /** The claims for this visit (empty on a first visit). */
  claims: ClaimResult[];
}

/**
 * Rebuilds the house for a visit: the seeded defects, then each round of claimed fixes in turn. Each round rolls
 * on its own stream, so the same run and claims always give the same house. A claimed fix is real with
 * `fixChance(honesty)`; otherwise it's botched into another of the item's candidate defects (chance `FIX.botch`,
 * if it has one) or left untouched. Items that weren't claimed don't change, and no item ever gets two defects.
 */
export function houseFor(level: LevelDef, run: Run, revisit: Revisit | null, honesty: number): House {
  let defects = rollDefects(level, run.seed, run.difficulty);
  let claims: ClaimResult[] = [];
  const candidates = new Map(level.inspectables.map((d) => [d.id, d.candidateDefects ?? []]));
  (revisit?.claims ?? []).forEach((claimed, k) => {
    const rng = mulberry32(streamSeed(run.seed, FIX_SALT + k));
    const ids = new Set(claimed);
    claims = [];
    const next: ActiveDefect[] = [];
    for (const d of defects) {
      if (!ids.has(d.itemId)) {
        next.push(d);
        continue;
      }
      const real = rng() < fixChance(honesty);
      const botch = rng();
      const pick = rng();
      if (real) {
        claims.push({ itemId: d.itemId, outcome: 'fixed', before: d.violation, after: null });
        continue;
      }
      const others = (candidates.get(d.itemId) ?? []).filter((c) => c.violation !== d.violation);
      if (others.length > 0 && botch < FIX.botch) {
        const c = others[Math.floor(pick * others.length)]!;
        next.push({ itemId: d.itemId, violation: c.violation, apply: { ...c.apply } });
        claims.push({ itemId: d.itemId, outcome: 'botched', before: d.violation, after: c.violation });
      } else {
        next.push(d);
        claims.push({ itemId: d.itemId, outcome: 'untouched', before: d.violation, after: d.violation });
      }
    }
    defects = next;
  });
  return { defects, claims };
}
