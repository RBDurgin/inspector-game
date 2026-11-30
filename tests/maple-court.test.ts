// Maple Court specifics. The shared checks run for every site in `tests/levels.test.ts`.
import { describe, expect, it } from 'vitest';
import { mapleCourt } from '../src/data/levels/maple-court';
import { FIXTURE_TRADE, TRADES } from '../src/data/codebook';
import { overlapsAny } from '../src/world/collision';
import { PLAYER } from '../src/player/movement';
import { pickTarget } from '../src/inspection/targeting';
import { roomOf } from '../src/inspection/tools/layout';
import { buildBriefing } from '../src/inspection/briefing';
import { levelGeometry } from './levelChecks';

const level = mapleCourt;
const { walls, colliders, targets } = levelGeometry(level);
const crawl = level.rooms.find((r) => r.id === 'crawlspace')!;

describe('Maple Court level', () => {
  it('has about 25 inspectables across all three trades and every room', () => {
    expect(level.inspectables.length).toBeGreaterThanOrEqual(24);
    expect(level.trades).toEqual(TRADES);
    for (const t of TRADES) {
      expect(level.inspectables.filter((d) => FIXTURE_TRADE[d.fixture] === t).length, t).toBeGreaterThanOrEqual(5);
    }
    const rooms = new Set(level.inspectables.map((d) => roomOf(level, d)?.id));
    expect([...rooms].sort()).toEqual(level.rooms.map((r) => r.id).sort());
    for (const kind of ['stud-bay', 'header', 'joist'] as const) {
      expect(level.inspectables.some((d) => d.fixture === kind), kind).toBe(true);
    }
  });

  it('is open-framed, and the joists are only in the crawlspace', () => {
    expect(level.openWalls).toBe(true);
    for (const d of level.inspectables.filter((x) => x.fixture === 'joist')) {
      expect(roomOf(level, d), d.id).toBe(crawl);
    }
  });

  it('you crouch to get into the crawlspace and cannot stand up inside it', () => {
    const inside = { x: 9, z: 8.25 };
    const at = (crouched: boolean) => ({
      radius: PLAYER.radius,
      bottom: 0,
      top: crouched ? PLAYER.crouchHeight : PLAYER.standHeight,
    });
    expect(overlapsAny(inside, at(false), colliders)).toBe(true);
    expect(overlapsAny(inside, at(true), colliders)).toBe(false);
    // The hatch: crouched you fit under its head, standing you don't.
    const hatch = { x: 9, z: 7 };
    expect(overlapsAny(hatch, at(true), colliders)).toBe(false);
    expect(overlapsAny(hatch, at(false), colliders)).toBe(true);
  });

  it('aims at a joist from below in the crawlspace', () => {
    const def = level.inspectables.find((d) => d.id === 'crawl-joist-middle')!;
    const eye = { x: 8, y: PLAYER.crouchHeight - PLAYER.eyeOffset, z: def.transform.pos.z + 0.02 };
    expect(pickTarget(eye, { x: 0, y: 1, z: 0 }, targets, walls)?.id).toBe('crawl-joist-middle');
  });

  it('the briefing lists all three trades with framing first', () => {
    const b = buildBriefing(level, 7, 'normal');
    expect(b.trades).toEqual(['framing', 'electrical', 'plumbing']);
    expect(b.rooms.find((r) => r.name === 'Crawlspace')!.counts).toEqual({ framing: 3, electrical: 0, plumbing: 0 });
  });
});
