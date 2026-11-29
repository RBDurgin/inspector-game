import { describe, expect, it } from 'vitest';
import { difficultyDetail, parseRunSetup, readSeedInput, runSearch } from '../src/core/runSetup';

describe('parseRunSetup', () => {
  it('reads seed, difficulty, debug, and the skip-title flag', () => {
    expect(parseRunSetup('?seed=42&difficulty=hard&debug=1&go=1')).toEqual({
      seed: 42,
      difficulty: 'hard',
      debug: true,
      skipTitle: true,
    });
  });

  it('defaults to a random seed and normal difficulty', () => {
    const s = parseRunSetup('', () => 0.5);
    expect(s.difficulty).toBe('normal');
    expect(s.seed).toBe(500_000);
    expect(s.debug).toBe(false);
    expect(s.skipTitle).toBe(false);
  });

  it('rolls a seed when the URL one is invalid', () => {
    expect(parseRunSetup('?seed=abc&difficulty=nope', () => 0).seed).toBe(1);
    expect(parseRunSetup('?difficulty=nope').difficulty).toBe('normal');
  });
});

describe('runSearch', () => {
  it('sets the run and keeps other params', () => {
    const q = new URLSearchParams(runSearch('?debug=1&seed=5', { seed: 9, difficulty: 'easy' }));
    expect(q.get('seed')).toBe('9');
    expect(q.get('difficulty')).toBe('easy');
    expect(q.get('debug')).toBe('1');
    expect(q.has('go')).toBe(false);
  });

  it('adds or drops the skip-title flag', () => {
    expect(new URLSearchParams(runSearch('', { seed: 1, difficulty: 'hard' }, true)).get('go')).toBe('1');
    expect(new URLSearchParams(runSearch('?go=1', { seed: 1, difficulty: 'hard' })).has('go')).toBe(false);
  });

  it('round-trips through parseRunSetup', () => {
    const run = { seed: 123456, difficulty: 'hard' as const };
    const s = parseRunSetup(runSearch('', run, true));
    expect(s).toMatchObject({ ...run, skipTitle: true });
  });
});

describe('readSeedInput', () => {
  it('accepts whole numbers in range', () => {
    expect(readSeedInput(' 77 ')).toEqual({ ok: true, seed: 77 });
    expect(readSeedInput('0')).toEqual({ ok: true, seed: 0 });
  });

  it('explains empty and bad input', () => {
    for (const bad of ['', '  ', '-3', '1.5', 'seven', '99999999999']) {
      const r = readSeedInput(bad);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message.length).toBeGreaterThan(0);
    }
  });
});

describe('difficultyDetail', () => {
  it('summarizes the preset', () => {
    expect(difficultyDetail('normal')).toMatch(/^\d+–\d+ defects · clean house \d+%$/);
  });
});
