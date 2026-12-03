import { describe, expect, it } from 'vitest';
import { careerSearch, difficultyDetail, parseRunSetup, parseSite, readSeedInput, runSearch } from '../src/core/runSetup';

describe('parseRunSetup', () => {
  it('reads site, seed, difficulty, debug, and the skip-title flag', () => {
    expect(parseRunSetup('?site=elm-street&seed=42&difficulty=hard&debug=1&go=1')).toEqual({
      site: 'elm-street',
      seed: 42,
      difficulty: 'hard',
      debug: true,
      skipTitle: true,
      career: false,
    });
  });

  it('defaults to a random seed and normal difficulty', () => {
    const s = parseRunSetup('', () => 0.5);
    expect(s.difficulty).toBe('normal');
    expect(s.seed).toBe(500_000);
    expect(s.debug).toBe(false);
    expect(s.skipTitle).toBe(false);
    expect(s.site).toBe('elm-street');
  });

  it('picks a playable site, falling back to Elm Street for an unknown one', () => {
    expect(parseRunSetup('?site=nowhere').site).toBe('elm-street');
    expect(parseRunSetup('?site=maple-court').site).toBe('maple-court');
  });

  it('rolls a seed when the URL one is invalid', () => {
    expect(parseRunSetup('?seed=abc&difficulty=nope', () => 0).seed).toBe(1);
    expect(parseRunSetup('?difficulty=nope').difficulty).toBe('normal');
  });
});

describe('runSearch', () => {
  it('sets the run and keeps other params', () => {
    const q = new URLSearchParams(runSearch('?debug=1&seed=5', { site: 'elm-street', seed: 9, difficulty: 'easy' }));
    expect(q.get('seed')).toBe('9');
    expect(q.get('difficulty')).toBe('easy');
    expect(q.get('site')).toBe('elm-street');
    expect(q.get('debug')).toBe('1');
    expect(q.has('go')).toBe(false);
  });

  it('adds or drops the skip-title flag', () => {
    expect(new URLSearchParams(runSearch('', { site: 'elm-street', seed: 1, difficulty: 'hard' }, true)).get('go')).toBe('1');
    expect(new URLSearchParams(runSearch('?go=1', { site: 'elm-street', seed: 1, difficulty: 'hard' })).has('go')).toBe(false);
  });

  it('round-trips through parseRunSetup', () => {
    const run = { site: 'elm-street', seed: 123456, difficulty: 'hard' as const };
    const s = parseRunSetup(runSearch('', run, true));
    expect(s).toMatchObject({ ...run, skipTitle: true });
  });
});

describe('parseSite', () => {
  it('accepts only known ids', () => {
    expect(parseSite('b', ['a', 'b'])).toBe('b');
    expect(parseSite('c', ['a', 'b'])).toBeNull();
    expect(parseSite(null)).toBeNull();
    expect(parseSite('elm-street')).toBe('elm-street');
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

  it("shows the site's tuned count", () => {
    expect(difficultyDetail('hard', 'elm-street')).toMatch(/^5–8 defects/);
    expect(difficultyDetail('hard', 'maple-court')).toMatch(/^5–7 defects/);
    expect(difficultyDetail('hard', 'no-such-site')).toBe(difficultyDetail('hard'));
  });
});

describe('career mode in the URL', () => {
  it('reads the career flag', () => {
    expect(parseRunSetup('?career=1').career).toBe(true);
    expect(parseRunSetup('?career=0').career).toBe(false);
    expect(parseRunSetup('').career).toBe(false);
  });

  it('keeps the career flag through runSearch, so a career run can be replayed from its URL', () => {
    const q = runSearch('?career=1', { site: 'maple-court', seed: 7, difficulty: 'hard' });
    expect(parseRunSetup(q)).toMatchObject({ career: true, site: 'maple-court', seed: 7, difficulty: 'hard' });
  });

  it('careerSearch opens the desk without a run, or the title without the seed', () => {
    const desk = new URLSearchParams(careerSearch('?debug=1&site=maple-court&seed=4&difficulty=hard&go=1', true));
    expect([...desk.keys()].sort()).toEqual(['career', 'debug']);
    const title = new URLSearchParams(careerSearch('?career=1&site=maple-court&seed=4&difficulty=hard&go=1', false));
    expect(Object.fromEntries(title)).toEqual({ site: 'maple-court', difficulty: 'hard' });
    expect(careerSearch('?career=1', false)).toBe('');
  });
});
