import { describe, expect, it } from 'vitest';
import {
  DIFFICULTIES,
  DIFFICULTY_PRESETS,
  defectOverrides,
  mulberry32,
  parseDifficulty,
  parseSeed,
  rollDefects,
} from '../src/scoring/seed';
import { elmStreet } from '../src/data/levels/elm-street';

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

  it('respects the difficulty count, one defect per item, from the item candidates', () => {
    for (const d of DIFFICULTIES) {
      const { min, max } = DIFFICULTY_PRESETS[d];
      let clean = 0;
      for (const seed of SEEDS) {
        const defects = rollDefects(elmStreet, seed, d);
        if (defects.length === 0) {
          clean++;
          continue;
        }
        expect(defects.length).toBeGreaterThanOrEqual(min);
        expect(defects.length).toBeLessThanOrEqual(max);
        expect(new Set(defects.map((x) => x.itemId)).size).toBe(defects.length);
        for (const x of defects) {
          const def = elmStreet.inspectables.find((i) => i.id === x.itemId)!;
          expect(def.candidateDefects).toContainEqual({ violation: x.violation, apply: x.apply });
        }
      }
      // Clean houses happen, but rarely.
      expect(clean).toBeGreaterThan(0);
      expect(clean).toBeLessThan(SEEDS.length * 0.25);
    }
  });

  it('caps the count at the number of items that can have defects', () => {
    const tiny = { ...elmStreet, inspectables: elmStreet.inspectables.slice(0, 2) };
    for (const seed of SEEDS) expect(rollDefects(tiny, seed, 'hard').length).toBeLessThanOrEqual(2);
  });

  it('builds per-item overrides', () => {
    const map = defectOverrides([{ itemId: 'a', violation: 'E-POLARITY', apply: { wiring: 'reversed' } }]);
    expect(map.get('a')).toEqual({ wiring: 'reversed' });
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
