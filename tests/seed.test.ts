import { describe, expect, it } from 'vitest';
import {
  DIFFICULTIES,
  DIFFICULTY_PRESETS,
  defectOverrides,
  mulberry32,
  parseDifficulty,
  parseSeed,
  presetFor,
  randomSeed,
  rollDefects,
  weightedIndex,
  MAX_RANDOM_SEED,
} from '../src/scoring/seed';
import { elmStreet } from '../src/data/levels/elm-street';
import { SITES } from '../src/data/levels';
import { TRADES, getViolation } from '../src/data/codebook';
import type { LevelDef } from '../src/world/levelTypes';

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 1);

describe('mulberry32', () => {
  it('is deterministic and in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});

describe('rollDefects', () => {
  it('gives the same defects for the same seed and difficulty', () => {
    for (const seed of SEEDS.slice(0, 20)) {
      expect(rollDefects(elmStreet, seed, 'normal')).toEqual(rollDefects(elmStreet, seed, 'normal'));
    }
  });

  it('different seeds give different runs', () => {
    const runs = new Set(SEEDS.map((s) => JSON.stringify(rollDefects(elmStreet, s, 'normal'))));
    expect(runs.size).toBeGreaterThan(50);
  });

  it.each(SITES.map((l) => [l.id, l] as const))(
    '%s: respects the site preset count, one defect per item, from the item candidates',
    (_id, level) => {
      for (const d of DIFFICULTIES) {
        const { min, max } = presetFor(level, d);
        let clean = 0;
        for (const seed of SEEDS) {
          const defects = rollDefects(level, seed, d);
          if (defects.length === 0) {
            clean++;
            continue;
          }
          expect(defects.length).toBeGreaterThanOrEqual(min);
          expect(defects.length).toBeLessThanOrEqual(max);
          expect(new Set(defects.map((x) => x.itemId)).size).toBe(defects.length);
          for (const x of defects) {
            const def = level.inspectables.find((i) => i.id === x.itemId)!;
            expect(def.candidateDefects).toContainEqual({ violation: x.violation, apply: x.apply });
          }
        }
        // Clean houses happen, but rarely.
        expect(clean).toBeGreaterThan(0);
        expect(clean).toBeLessThan(SEEDS.length * 0.25);
      }
    },
  );

  it('caps the count at the number of items that can have defects', () => {
    const tiny = { ...elmStreet, inspectables: elmStreet.inspectables.slice(0, 2) };
    for (const seed of SEEDS) expect(rollDefects(tiny, seed, 'hard').length).toBeLessThanOrEqual(2);
  });

  it('builds per-item overrides', () => {
    const map = defectOverrides([{ itemId: 'a', violation: 'E-POLARITY', apply: { wiring: 'reversed' } }]);
    expect(map.get('a')).toEqual({ wiring: 'reversed' });
  });
});

describe('presetFor', () => {
  it('is the shared preset when the site has no tuning', () => {
    for (const d of DIFFICULTIES) expect(presetFor({}, d)).toEqual(DIFFICULTY_PRESETS[d]);
  });

  it('merges a site tuning over the shared preset', () => {
    const p = presetFor({ tuning: { hard: { max: 6, toolWeight: 1 } } }, 'hard');
    expect(p).toEqual({ ...DIFFICULTY_PRESETS.hard, max: 6, toolWeight: 1 });
    expect(presetFor({ tuning: { hard: { max: 6 } } }, 'easy')).toEqual(DIFFICULTY_PRESETS.easy);
  });
});

describe.each(SITES.map((l) => [l.id, l] as const))('difficulty tuning: %s', (_id, level: LevelDef) => {
  const ALL = Array.from({ length: 2000 }, (_, i) => i * 104729 + 3);
  type D = (typeof DIFFICULTIES)[number];
  const runs = new Map(DIFFICULTIES.map((d) => [d, ALL.map((s) => rollDefects(level, s, d))]));
  const all = (d: D) => runs.get(d)!.flat();

  /** Share of seeded defects that need a tool (not visible by eye). */
  const toolShare = (d: D) => {
    const xs = all(d);
    return xs.filter((x) => getViolation(x.violation)?.detection !== 'visual').length / xs.length;
  };

  it('harder presets seed more defects', () => {
    const mean = (d: D) => all(d).length / ALL.length;
    expect(mean('easy')).toBeLessThan(mean('normal'));
    expect(mean('normal')).toBeLessThan(mean('hard'));
  });

  it('harder presets lean on tool-only defects', () => {
    const easy = toolShare('easy');
    const normal = toolShare('normal');
    const hard = toolShare('hard');
    expect(easy).toBeLessThan(normal);
    expect(normal).toBeLessThan(hard);
    // Easy is mostly "spot it by eye"; hard is mostly tool work.
    expect(easy).toBeLessThan(0.45);
    expect(hard).toBeGreaterThan(0.6);
  });

  it('every trade of the site gets a fair share of the defects', () => {
    for (const d of DIFFICULTIES) {
      const xs = all(d);
      for (const t of TRADES.filter((t) => level.trades.includes(t))) {
        const share = xs.filter((x) => getViolation(x.violation)?.trade === t).length / xs.length;
        expect(share, `${t} on ${d}`).toBeGreaterThan(0.1);
      }
    }
  });

  it('site presets are sane', () => {
    for (const d of DIFFICULTIES) {
      const p = presetFor(level, d);
      expect(p.min).toBeGreaterThanOrEqual(1);
      expect(p.max).toBeGreaterThanOrEqual(p.min);
      expect(p.cleanChance).toBeGreaterThan(0);
      expect(p.cleanChance).toBeLessThan(0.15);
      expect(p.toolWeight).toBeGreaterThan(0);
    }
  });
});

describe('Maple Court tuning', () => {
  const ALL = Array.from({ length: 2000 }, (_, i) => i * 104729 + 3);
  const share = (level: LevelDef, d: (typeof DIFFICULTIES)[number]) => {
    const xs = ALL.flatMap((s) => rollDefects(level, s, d));
    return xs.filter((x) => getViolation(x.violation)?.detection !== 'visual').length / xs.length;
  };
  const maple = SITES.find((l) => l.id === 'maple-court')!;

  it('is a step more tool-heavy than Elm Street at every difficulty, but not out of reach', () => {
    for (const d of DIFFICULTIES) {
      expect(share(maple, d)).toBeGreaterThan(share(elmStreet, d));
      expect(share(maple, d) - share(elmStreet, d)).toBeLessThan(0.2);
    }
  });
});

describe('weightedIndex', () => {
  it('picks by weight', () => {
    expect(weightedIndex([1, 1], 0)).toBe(0);
    expect(weightedIndex([1, 1], 0.49)).toBe(0);
    expect(weightedIndex([1, 1], 0.51)).toBe(1);
    expect(weightedIndex([1, 3], 0.3)).toBe(1);
    expect(weightedIndex([2], 0.999)).toBe(0);
  });
});

describe('randomSeed', () => {
  it('gives short positive seeds', () => {
    expect(randomSeed(() => 0)).toBe(1);
    expect(randomSeed(() => 0.999999999)).toBe(MAX_RANDOM_SEED);
  });
});

describe('parsing', () => {
  it('parses seeds', () => {
    expect(parseSeed('123')).toBe(123);
    expect(parseSeed(' 0 ')).toBe(0);
    expect(parseSeed('4294967295')).toBe(4294967295);
    expect(parseSeed('4294967296')).toBeNull();
    expect(parseSeed('-1')).toBeNull();
    expect(parseSeed('1.5')).toBeNull();
    expect(parseSeed('abc')).toBeNull();
    expect(parseSeed(null)).toBeNull();
  });

  it('parses difficulty', () => {
    expect(parseDifficulty('hard')).toBe('hard');
    expect(parseDifficulty('HARD')).toBeNull();
    expect(parseDifficulty(null)).toBeNull();
  });
});
