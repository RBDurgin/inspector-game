import { describe, expect, it } from 'vitest';
import {
  FIX,
  MAX_VISITS,
  claimsAfter,
  fixChance,
  followUpPay,
  houseFor,
  rollSeedFor,
  visitOf,
  type Revisit,
  type VisitResult,
} from '../src/career/reinspect';
import { SITES, siteById } from '../src/data/levels';
import { contractorFor } from '../src/data/contractors';
import { defectOverrides, rollDefects, type Difficulty } from '../src/scoring/seed';
import { placeLevel } from '../src/inspection/placement';
import { violationsOf } from '../src/inspection/truth';
import type { Outcome } from '../src/scoring/scoring';
import type { LevelDef } from '../src/world/levelTypes';

const elm = siteById('elm-street')!;
const run = (seed: number, difficulty: Difficulty = 'hard') => ({ site: elm.id, seed, difficulty });

/** A seed whose house has at least `n` defects. */
function seedWith(level: LevelDef, n: number, difficulty: Difficulty = 'hard'): number {
  for (let s = 1; ; s++) if (rollDefects(level, s, difficulty).length >= n) return s;
}

const result = (items: [string, Outcome][], verdict: 'pass' | 'fail' = 'fail', correctVerdict: 'pass' | 'fail' = 'fail'): VisitResult => ({
  verdict,
  correctVerdict,
  items: items.map(([id, outcome]) => ({ id, outcome })),
});

describe('claimsAfter', () => {
  const items: [string, Outcome][] = [
    ['a', 'correct'],
    ['b', 'wrong-cite'],
    ['c', 'missed'],
    ['d', 'correct'],
    ['e', 'false-flag'],
  ];

  it('claims only the items cited correctly, after a correct FAIL', () => {
    expect(claimsAfter(result(items), null)).toEqual(['a', 'd']);
  });

  it('books nothing after a PASS, a wrong FAIL, or nothing cited correctly', () => {
    expect(claimsAfter(result(items, 'pass'), null)).toBeNull();
    expect(claimsAfter(result(items, 'fail', 'pass'), null)).toBeNull();
    expect(claimsAfter(result([['b', 'wrong-cite'], ['c', 'missed']]), null)).toBeNull();
  });

  it('stops at the last visit', () => {
    const second: Revisit = { fromJob: 1, claims: [['x']] };
    expect(claimsAfter(result(items), second)).toEqual(['a', 'd']);
    const last: Revisit = { fromJob: 1, claims: Array.from({ length: MAX_VISITS - 1 }, () => ['x']) };
    expect(visitOf(last)).toBe(MAX_VISITS);
    expect(claimsAfter(result(items), last)).toBeNull();
  });
});

describe('fees and seeds', () => {
  it('pays a share of the visit before, to $10', () => {
    expect(followUpPay(450)).toBe(270);
    expect(followUpPay(455)).toBe(270);
    expect(followUpPay(0)).toBe(0);
  });

  it('keeps the first visit on the run seed and gives each follow-up its own', () => {
    expect(rollSeedFor(42, null)).toBe(42);
    const two = rollSeedFor(42, { fromJob: 1, claims: [['a']] });
    const three = rollSeedFor(42, { fromJob: 1, claims: [['a'], ['b']] });
    expect(new Set([42, two, three]).size).toBe(3);
  });

  it('fixes more often with more honesty, within [0, 1]', () => {
    expect(fixChance(0.7)).toBeGreaterThan(fixChance(0.55));
    expect(fixChance(0)).toBeCloseTo(FIX.base);
    expect(fixChance(10)).toBe(1);
  });
});

describe('houseFor', () => {
  const seed = seedWith(elm, 5);
  const base = rollDefects(elm, seed, 'hard');
  const claimed = base.slice(0, 3).map((d) => d.itemId);
  const revisit: Revisit = { fromJob: 1, claims: [claimed] };

  it('is the seeded house on a first visit', () => {
    expect(houseFor(elm, run(seed), null, 0.7)).toEqual({ defects: base, claims: [] });
  });

  it('is deterministic', () => {
    expect(houseFor(elm, run(seed), revisit, 0.7)).toEqual(houseFor(elm, run(seed), revisit, 0.7));
  });

  it('reports one result per claimed item and leaves the others alone', () => {
    const h = houseFor(elm, run(seed), revisit, 0.7);
    expect(h.claims.map((c) => c.itemId)).toEqual(claimed);
    for (const d of base.slice(3)) expect(h.defects).toContainEqual(d);
    // No item gets a defect it didn't have, and none gets two.
    const ids = h.defects.map((d) => d.itemId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(base.some((d) => d.itemId === id)).toBe(true);
  });

  it('matches each outcome to the defects', () => {
    for (let s = 1; s <= 60; s++) {
      const b = rollDefects(elm, s, 'hard');
      if (b.length === 0) continue;
      const r: Revisit = { fromJob: 1, claims: [b.map((d) => d.itemId)] };
      const h = houseFor(elm, run(s), r, 0.5);
      for (const c of h.claims) {
        const now = h.defects.find((d) => d.itemId === c.itemId);
        expect(c.before).toBe(b.find((d) => d.itemId === c.itemId)!.violation);
        if (c.outcome === 'fixed') expect(now).toBeUndefined();
        else expect(now!.violation).toBe(c.after);
        if (c.outcome === 'untouched') expect(c.after).toBe(c.before);
        if (c.outcome === 'botched') {
          expect(c.after).not.toBe(c.before);
          const cands = elm.inspectables.find((d) => d.id === c.itemId)!.candidateDefects!;
          expect(cands.map((x) => x.violation)).toContain(c.after);
        }
      }
    }
  });

  it('fixes about fixChance of the claims, and every outcome happens', () => {
    const tally = { fixed: 0, untouched: 0, botched: 0 };
    for (let s = 1; s <= 400; s++) {
      const b = rollDefects(elm, s, 'hard');
      if (b.length === 0) continue;
      const h = houseFor(elm, run(s), { fromJob: 1, claims: [b.map((d) => d.itemId)] }, 0.7);
      for (const c of h.claims) tally[c.outcome]++;
    }
    const n = tally.fixed + tally.untouched + tally.botched;
    expect(tally.fixed / n).toBeGreaterThan(fixChance(0.7) - 0.06);
    expect(tally.fixed / n).toBeLessThan(fixChance(0.7) + 0.06);
    expect(tally.untouched).toBeGreaterThan(0);
    expect(tally.botched).toBeGreaterThan(0);
  });

  it('builds a third visit on top of the second', () => {
    const two = houseFor(elm, run(seed), revisit, 0.7);
    const left = two.defects.map((d) => d.itemId);
    const three = houseFor(elm, run(seed), { fromJob: 1, claims: [claimed, left.slice(0, 1)] }, 0.7);
    for (const d of two.defects.slice(1)) expect(three.defects).toContainEqual(d);
    expect(three.claims.map((c) => c.itemId)).toEqual(left.slice(0, 1));
  });

  for (const level of SITES) {
    it(`${level.id}: the follow-up house's truth is what the claims say`, () => {
      const honesty = contractorFor(level.id)!.honesty;
      for (let s = 1; s <= 30; s++) {
        const r = { site: level.id, seed: s, difficulty: 'hard' as const };
        const b = rollDefects(level, s, 'hard');
        if (b.length === 0) continue;
        const h = houseFor(level, r, { fromJob: 1, claims: [b.map((d) => d.itemId)] }, honesty);
        const placed = placeLevel(level, defectOverrides(h.defects));
        const truth = new Map(
          placed.level.inspectables.map((d) => [d.id, violationsOf(placed.level, d, placed.states.get(d.id)!)]),
        );
        for (const [id, v] of truth) {
          const want = h.defects.find((d) => d.itemId === id);
          expect(v, `${level.id} seed ${s} ${id}`).toEqual(want ? [want.violation] : []);
        }
      }
    });
  }
});
