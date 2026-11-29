import { describe, expect, it } from 'vitest';
import type { Box } from '../src/world/geometry';
import { moveAndCollide, overlapsAny, resolve, type Body } from '../src/world/collision';
import { wallBoxes } from '../src/world/walls';

const body: Body = { radius: 0.3, bottom: 0, top: 1.8 };
// A wall along x = 0 (thickness 0.2), spanning z in [-5, 5].
const wall: Box = { minX: -0.1, maxX: 0.1, minY: 0, maxY: 2.7, minZ: -5, maxZ: 5 };

describe('collision', () => {
  it('stops the body at the wall surface', () => {
    const p = moveAndCollide({ x: -2, z: 0 }, { x: 3, z: 0 }, body, [wall]);
    expect(p.x).toBeCloseTo(-0.4);
    expect(p.z).toBeCloseTo(0);
  });

  it('slides along a wall when moving diagonally into it', () => {
    const p = moveAndCollide({ x: -0.5, z: 0 }, { x: 1, z: 1 }, body, [wall]);
    expect(p.x).toBeCloseTo(-0.4);
    expect(p.z).toBeCloseTo(1);
  });

  it('does not tunnel through a thin wall on a large move', () => {
    const p = moveAndCollide({ x: -1, z: 0 }, { x: 50, z: 0 }, body, [wall]);
    expect(p.x).toBeLessThan(0);
  });

  it('pushes a body whose center is inside a box out the nearest face', () => {
    const p = resolve({ x: 0.05, z: 0 }, body, [wall]);
    expect(p.x).toBeCloseTo(0.4);
  });

  it('ignores boxes the body passes under or over', () => {
    const header: Box = { ...wall, minY: 2.05 };
    const p = moveAndCollide({ x: -1, z: 0 }, { x: 2, z: 0 }, body, [header]);
    expect(p.x).toBeCloseTo(1);
  });

  it('settles in an inside corner', () => {
    const wallZ: Box = { minX: -5, maxX: 5, minY: 0, maxY: 2.7, minZ: -0.1, maxZ: 0.1 };
    const p = moveAndCollide({ x: -1, z: -1 }, { x: 2, z: 2 }, body, [wall, wallZ]);
    expect(p.x).toBeCloseTo(-0.4);
    expect(p.z).toBeCloseTo(-0.4);
    expect(overlapsAny(p, body, [wall, wallZ])).toBe(false);
  });

  it('walks through a doorway but not a doorway narrower than the body', () => {
    const wide = wallBoxes(
      { from: { x: 0, z: -5 }, to: { x: 0, z: 5 }, openings: [{ offset: 5, width: 0.9, height: 2.05 }] },
      { height: 2.7, thickness: 0.15 },
    );
    expect(moveAndCollide({ x: -1, z: 0 }, { x: 2, z: 0 }, body, wide).x).toBeCloseTo(1);

    const narrow = wallBoxes(
      { from: { x: 0, z: -5 }, to: { x: 0, z: 5 }, openings: [{ offset: 5, width: 0.5, height: 2.05 }] },
      { height: 2.7, thickness: 0.15 },
    );
    expect(moveAndCollide({ x: -1, z: 0 }, { x: 2, z: 0 }, body, narrow).x).toBeLessThan(0);
  });

  it('overlapsAny is false when just touching, true when penetrating', () => {
    expect(overlapsAny({ x: -0.4, z: 0 }, body, [wall])).toBe(false);
    expect(overlapsAny({ x: -0.35, z: 0 }, body, [wall])).toBe(true);
  });
});
