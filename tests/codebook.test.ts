import { describe, expect, it } from 'vitest';
import { CODEBOOK, FIXTURE_TRADE, getViolation, TRADE_PREFIX, TRADES, violationsForTrade } from '../src/data/codebook';
import { TOOL_IDS } from '../src/inspection/tools/types';
import { elmStreet } from '../src/data/levels/elm-street';

describe('codebook', () => {
  it('has unique ids prefixed by trade', () => {
    const ids = CODEBOOK.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const v of CODEBOOK) expect(v.id.startsWith(TRADE_PREFIX[v.trade]), v.id).toBe(true);
  });

  it('covers the catalog for every trade', () => {
    expect(CODEBOOK.length).toBeGreaterThanOrEqual(23);
    for (const t of TRADES) expect(violationsForTrade(t).length).toBeGreaterThanOrEqual(7);
  });

  it('fills every field and uses a known detection method', () => {
    for (const v of CODEBOOK) {
      for (const f of [v.section, v.basedOn, v.title, v.description, v.quip]) expect(f.trim()).not.toBe('');
      expect(v.section.startsWith('UIC ')).toBe(true);
      expect(['visual', ...TOOL_IDS]).toContain(v.detection);
    }
  });

  it('looks up violations by id', () => {
    expect(getViolation('E-GFCI')?.trade).toBe('electrical');
    expect(getViolation('nope')).toBeUndefined();
  });

  it('filters by trade', () => {
    expect(violationsForTrade('plumbing').every((v) => v.trade === 'plumbing')).toBe(true);
    expect(TRADES.reduce((n, t) => n + violationsForTrade(t).length, 0)).toBe(CODEBOOK.length);
    expect(violationsForTrade('framing').map((v) => v.id)).toEqual([
      'F-STUD-SPACING',
      'F-BORE-NOTCH',
      'F-JOIST-CUT',
      'F-HEADER',
      'F-NAIL-PLATE',
      'F-FIRE-BLOCK',
      'F-WET-LUMBER',
    ]);
  });

  it('assigns a trade to every fixture in the level', () => {
    for (const i of elmStreet.inspectables) expect(TRADES).toContain(FIXTURE_TRADE[i.fixture]);
  });
});
