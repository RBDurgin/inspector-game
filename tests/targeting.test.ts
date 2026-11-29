import { describe, expect, it } from 'vitest';
import type { Box } from '../src/world/geometry';
import { pickTarget, rayBox, REACH } from '../src/inspection/targeting';

const unit: Box = { minX: -0.5, maxX: 0.5, minY: -0.5, maxY: 0.5, minZ: -0.5, maxZ: 0.5 };
const at = (x: number, z: number, half = 0.1): Box => ({
  minX: x - half,
  maxX: x + half,
  minY: 1 - half,
  maxY: 1 + half,
  minZ: z - half,
  maxZ: z + half,
});
const eye = { x: 0, y: 1, z: 0 };
const north = { x: 0, y: 0, z: -1 };

describe('rayBox', () => {
  it('returns the entry distance for a hit', () => {
    expect(rayBox({ x: 0, y: 0, z: 5 }, { x: 0, y: 0, z: -1 }, unit)).toBeCloseTo(4.5);
  });

  it('misses a box beside the ray and a box behind it', () => {
    expect(rayBox({ x: 2, y: 0, z: 5 }, { x: 0, y: 0, z: -1 }, unit)).toBeNull();
    expect(rayBox({ x: 0, y: 0, z: 5 }, { x: 0, y: 0, z: 1 }, unit)).toBeNull();
  });

  it('handles diagonal rays', () => {
    const d = Math.SQRT1_2;
    expect(rayBox({ x: -2, y: 0, z: -2 }, { x: d, y: 0, z: d }, unit)).toBeCloseTo(1.5 * Math.SQRT2);
  });

  it('returns 0 when the ray starts inside the box', () => {
    expect(rayBox({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, unit)).toBe(0);
  });
});

describe('pickTarget', () => {
  it('picks the nearest target in reach', () => {
    const pick = pickTarget(eye, north, [
      { id: 'far', box: at(0, -1.8) },
      { id: 'near', box: at(0, -1) },
    ], []);
    expect(pick?.id).toBe('near');
    expect(pick?.distance).toBeCloseTo(0.9);
  });

  it('ignores targets beyond reach', () => {
    expect(pickTarget(eye, north, [{ id: 'x', box: at(0, -(REACH + 0.5)) }], [])).toBeNull();
  });

  it('does not see through a wall', () => {
    const wall: Box = { minX: -5, maxX: 5, minY: 0, maxY: 3, minZ: -0.6, maxZ: -0.5 };
    expect(pickTarget(eye, north, [{ id: 'x', box: at(0, -1) }], [wall])).toBeNull();
  });

  it('still hits a wall-mounted target whose hitbox pokes into the wall', () => {
    const wall: Box = { minX: -5, maxX: 5, minY: 0, maxY: 3, minZ: -1.15, maxZ: -1 };
    // An outlet on the wall face at z = -1, padded 0.05 into and out of the wall.
    const outlet: Box = { minX: -0.08, maxX: 0.08, minY: 0.9, maxY: 1.1, minZ: -1.05, maxZ: -0.93 };
    expect(pickTarget(eye, north, [{ id: 'outlet', box: outlet }], [wall])?.id).toBe('outlet');
  });

  it('returns null when aiming at nothing', () => {
    expect(pickTarget(eye, { x: 1, y: 0, z: 0 }, [{ id: 'x', box: at(0, -1) }], [])).toBeNull();
  });
});
