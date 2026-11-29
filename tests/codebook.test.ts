import { describe, expect, it } from 'vitest';
import { CODEBOOK, FIXTURE_TRADE, getViolation, TRADES, violationsForTrade } from '../src/data/codebook';
import { TOOL_IDS } from '../src/inspection/tools/types';
import { elmStreet } from '../src/data/levels/elm-street';

describe('codebook', () => {
  it('has unique ids prefixed by trade', () => {
    const ids = CODEBOOK.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const v of CODEBOOK) expect(v.id.startsWith(v.trade === 'electrical' ? 'E-' : 'P-')).toBe(true);
  });

  it('covers the v1 catalog for both trades', () => {
    expect(CODEBOOK.length).toBeGreaterThanOrEqual(16);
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
    expect(violationsForTrade('electrical').length + violationsForTrade('plumbing').length).toBe(CODEBOOK.length);
  });

  it('assigns a trade to every fixture in the level', () => {
    for (const i of elmStreet.inspectables) expect(TRADES).toContain(FIXTURE_TRADE[i.fixture]);
  });
});
