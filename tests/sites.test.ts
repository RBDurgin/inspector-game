import { describe, expect, it } from 'vitest';
import { DEFAULT_SITE_ID, SITE_IDS, SITES, UPCOMING_SITES, siteById } from '../src/data/levels';
import { FIXTURE_TRADE, TRADES } from '../src/data/codebook';

describe('site registry', () => {
  it('has unique ids, and upcoming sites are not playable', () => {
    expect(new Set(SITE_IDS).size).toBe(SITES.length);
    for (const u of UPCOMING_SITES) expect(siteById(u.id)).toBeUndefined();
  });

  it('looks sites up by id and has a playable default', () => {
    expect(siteById(DEFAULT_SITE_ID)?.id).toBe(DEFAULT_SITE_ID);
    for (const s of SITES) expect(siteById(s.id)).toBe(s);
    expect(siteById('nope')).toBeUndefined();
  });

  it("each site's trades are exactly the trades of its fixtures, in codebook order", () => {
    for (const s of SITES) {
      const used = new Set(s.inspectables.map((d) => FIXTURE_TRADE[d.fixture]));
      expect(s.trades, s.id).toEqual(TRADES.filter((t) => used.has(t)));
      expect(s.blurb.length, s.id).toBeGreaterThan(0);
    }
  });
});
