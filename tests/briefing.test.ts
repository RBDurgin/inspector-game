import { describe, expect, it } from 'vitest';
import { buildBriefing, scoringRules } from '../src/inspection/briefing';
import { elmStreet } from '../src/data/levels/elm-street';
import { POINTS } from '../src/scoring/scoring';

describe('buildBriefing', () => {
  const b = buildBriefing(elmStreet, 42, 'hard');

  it('is a first visit unless told otherwise, and lists the re-check items on a follow-up', () => {
    expect(b.visit).toBe(1);
    expect(b.recheck).toEqual([]);
    const f = buildBriefing(elmStreet, 42, 'hard', { visit: 2, recheck: ['Panel'] });
    expect(f).toMatchObject({ visit: 2, recheck: ['Panel'] });
  });

  it('carries the level flavor, seed, and difficulty', () => {
    expect(b.address).toBe(elmStreet.name);
    expect(b.permit).toBe(elmStreet.briefing.permit);
    expect(b.contractorNote).toBe(elmStreet.briefing.contractorNote);
    expect(b.seed).toBe(42);
    expect(b.difficulty).toBe('hard');
  });

  it('counts every item once, by room and trade, in level order', () => {
    const sum = b.rooms.reduce((n, r) => n + r.counts.framing + r.counts.electrical + r.counts.plumbing, 0);
    expect(sum).toBe(elmStreet.inspectables.length);
    expect(b.total).toBe(elmStreet.inspectables.length);
    expect(b.rooms.map((r) => r.name)).toEqual(['Kitchen', 'Bathroom', 'Utility Room', 'Hall']);
    expect(b.rooms.find((r) => r.name === 'Hall')!.counts.plumbing).toBe(0);
    expect(b.trades).toEqual(elmStreet.trades);
  });

  it('drops rooms with nothing to inspect and rejects items outside every room', () => {
    const bare = { ...elmStreet, inspectables: elmStreet.inspectables.filter((i) => i.id.startsWith('kitchen-')) };
    expect(buildBriefing(bare, 1, 'easy').rooms.map((r) => r.name)).toEqual(['Kitchen']);
    const lost = { ...elmStreet, inspectables: [{ ...elmStreet.inspectables[0]!, transform: { pos: { x: 50, y: 0, z: 50 } } }] };
    expect(() => buildBriefing(lost, 1, 'easy')).toThrow(/not inside a room/);
  });

  it('states the scoring rules from the point table', () => {
    const rules = scoringRules().join('\n');
    expect(rules).toContain(`+${POINTS.correct}`);
    expect(rules).toContain(`−${-POINTS.falseFlag}`);
    expect(rules).toContain(`−${-POINTS.missed}`);
    expect(rules).toContain(`−${-POINTS.verdictWrong}`);
  });
});
