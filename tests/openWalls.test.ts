import { describe, expect, it } from 'vitest';
import { LUMBER_T, frameBox, frameWall, framingCovers, outsideSide, studLine } from '../src/world/openWalls';
import { lowCeilingBoxes, wallBoxes } from '../src/world/walls';
import { mapleCourt } from '../src/data/levels/maple-court';
import { elmStreet } from '../src/data/levels/elm-street';
import { M_PER_IN } from '../src/inspection/tools/units';
import type { Box } from '../src/world/geometry';
import type { WallDef } from '../src/world/levelTypes';
import { overlaps } from './levelChecks';

const IN = M_PER_IN;
const inside = (a: Box, b: Box, eps = 1e-9) =>
  a.minX >= b.minX - eps && a.maxX <= b.maxX + eps &&
  a.minY >= b.minY - eps && a.maxY <= b.maxY + eps &&
  a.minZ >= b.minZ - eps && a.maxZ <= b.maxZ + eps;

describe('studLine', () => {
  it('puts studs at both ends and no more than 16" apart', () => {
    for (const len of [0.5, 1.2192, 2, 3.7]) {
      const xs = studLine(0, len);
      expect(xs[0]).toBeCloseTo(LUMBER_T / 2);
      expect(xs.at(-1)).toBeCloseTo(len - LUMBER_T / 2);
      for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeLessThanOrEqual(16 * IN + 1e-9);
    }
    expect(studLine(0, 0.03)).toEqual([0.015]);
  });
});

describe('frameBox', () => {
  const t = 0.09;
  const H = 2.44;
  it('frames a full-height run with plates and studs, all inside the wall box', () => {
    const box: Box = { minX: 0, maxX: 2, minY: 0, maxY: H, minZ: -t / 2, maxZ: t / 2 };
    const m = frameBox(box, 'x', H);
    for (const b of m) expect(inside(b, box)).toBe(true);
    expect(m.filter((b) => b.maxX - b.minX > 1).map((b) => [b.minY, b.maxY])).toEqual([
      [H - 2 * LUMBER_T, H],
      [0, LUMBER_T],
    ]);
    expect(m.filter((b) => b.maxX - b.minX < 0.05).length).toBe(studLine(0, 2).length);
  });

  it('puts a header above an opening and a rough sill under a window', () => {
    const above: Box = { minX: 0, maxX: 0.03, minY: 2.03, maxY: H, minZ: 0, maxZ: 1 };
    const m = frameBox(above, 'z', H);
    expect(m.some((b) => b.minY === 2.03 && b.maxY - b.minY > 0.2)).toBe(true); // header
    for (const b of m) expect(inside(b, above)).toBe(true);
    const below: Box = { minX: 0, maxX: 1, minY: 0, maxY: 0.9, minZ: 0, maxZ: t };
    const s = frameBox(below, 'x', H);
    expect(s.some((b) => b.maxY === 0.9 && b.maxX - b.minX === 1)).toBe(true); // rough sill
    for (const b of s) expect(inside(b, below)).toBe(true);
  });
});

describe('open walls on Maple Court', () => {
  const covers = framingCovers(mapleCourt.inspectables, mapleCourt.wallThickness);
  const defaults = { height: mapleCourt.wallHeight, thickness: mapleCourt.wallThickness };

  it('every member stays inside its wall boxes, and none sits behind inspectable framing', () => {
    for (const wall of mapleCourt.walls.filter((w) => !w.solid)) {
      const boxes = wallBoxes(wall, defaults);
      const { members } = frameWall(mapleCourt, wall, covers);
      expect(members.length).toBeGreaterThan(0);
      for (const m of members) {
        expect(boxes.some((b) => inside(m, b))).toBe(true);
        for (const c of covers) expect(overlaps(m, c)).toBe(false);
      }
    }
  });

  it('hides wall studs behind a stud bay but keeps them elsewhere on that wall', () => {
    const wall = mapleCourt.walls.find((w) => w.from.x === 12 && w.to.x === 12 && w.to.z === 7)!;
    const all = frameWall(mapleCourt, wall).members;
    const shown = frameWall(mapleCourt, wall, covers).members;
    expect(shown.length).toBeLessThan(all.length);
    expect(shown.some((m) => m.maxZ < 1)).toBe(true);
  });

  it('sheathes exterior walls on the outside only', () => {
    const north = mapleCourt.walls[0]!;
    expect(outsideSide(mapleCourt, north)).toBe(-1);
    const sheet = frameWall(mapleCourt, north).sheathing;
    expect(sheet.length).toBe(wallBoxes(north, defaults).length);
    for (const s of sheet) expect(s.maxZ).toBeCloseTo(-mapleCourt.wallThickness / 2);
    const east: WallDef = mapleCourt.walls.find((w) => w.from.x === 16)!;
    expect(outsideSide(mapleCourt, east)).toBe(1);
    const interior = mapleCourt.walls.find((w) => w.from.z === 4 && w.to.z === 4)!;
    expect(outsideSide(mapleCourt, interior)).toBe(0);
    expect(frameWall(mapleCourt, interior).sheathing).toEqual([]);
  });
});

describe('lowCeilingBoxes', () => {
  it('fills the space above a low ceiling, and nothing on a site without one', () => {
    expect(lowCeilingBoxes(elmStreet)).toEqual([]);
    const [box, ...rest] = lowCeilingBoxes(mapleCourt);
    expect(rest).toEqual([]);
    expect(box).toEqual({ minX: 6, maxX: 12, minY: 1.45, maxY: mapleCourt.wallHeight, minZ: 7, maxZ: 9.5 });
  });
});
