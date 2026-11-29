import { describe, expect, it } from 'vitest';
import { wallBoxes } from '../src/world/walls';

const D = { height: 2.7, thickness: 0.2 };

describe('wallBoxes', () => {
  it('makes one box for a plain wall, extended by half thickness at each end', () => {
    const boxes = wallBoxes({ from: { x: 0, z: 0 }, to: { x: 4, z: 0 } }, D);
    expect(boxes).toEqual([{ minX: -0.1, maxX: 4.1, minY: 0, maxY: 2.7, minZ: -0.1, maxZ: 0.1 }]);
  });

  it('handles walls along z and walls drawn in the negative direction', () => {
    const [a] = wallBoxes({ from: { x: 3, z: 5 }, to: { x: 3, z: 1 } }, D);
    expect(a).toMatchObject({ minX: 2.9, maxX: 3.1 });
    expect(a!.minZ).toBeCloseTo(0.9);
    expect(a!.maxZ).toBeCloseTo(5.1);
  });

  it('cuts a doorway into two side pieces and a header', () => {
    const boxes = wallBoxes(
      { from: { x: 0, z: 0 }, to: { x: 4, z: 0 }, openings: [{ offset: 2, width: 1, height: 2 }] },
      D,
    );
    expect(boxes).toHaveLength(3);
    expect(boxes).toContainEqual(expect.objectContaining({ minX: -0.1, maxX: 1.5, minY: 0, maxY: 2.7 }));
    expect(boxes).toContainEqual(expect.objectContaining({ minX: 1.5, maxX: 2.5, minY: 2, maxY: 2.7 }));
    expect(boxes).toContainEqual(expect.objectContaining({ minX: 2.5, maxX: 4.1, minY: 0, maxY: 2.7 }));
  });

  it('adds a piece below a window', () => {
    const boxes = wallBoxes(
      { from: { x: 0, z: 0 }, to: { x: 4, z: 0 }, openings: [{ offset: 2, width: 1, height: 1, sill: 1 }] },
      D,
    );
    expect(boxes).toHaveLength(4);
    expect(boxes).toContainEqual(expect.objectContaining({ minX: 1.5, maxX: 2.5, minY: 0, maxY: 1 }));
    expect(boxes).toContainEqual(expect.objectContaining({ minX: 1.5, maxX: 2.5, minY: 2, maxY: 2.7 }));
  });

  it('omits the header when an opening reaches the top of the wall', () => {
    const boxes = wallBoxes(
      { from: { x: 0, z: 0 }, to: { x: 4, z: 0 }, openings: [{ offset: 2, width: 1, height: 2.7 }] },
      D,
    );
    expect(boxes).toHaveLength(2);
  });

  it('rejects diagonal walls and bad openings', () => {
    expect(() => wallBoxes({ from: { x: 0, z: 0 }, to: { x: 1, z: 1 } }, D)).toThrow(/axis-aligned/);
    const wall = (openings: { offset: number; width: number; height: number }[]) =>
      wallBoxes({ from: { x: 0, z: 0 }, to: { x: 4, z: 0 }, openings }, D);
    expect(() => wall([{ offset: 3.8, width: 1, height: 2 }])).toThrow(/does not fit/);
    expect(() => wall([{ offset: 2, width: 1, height: 3 }])).toThrow(/taller/);
    expect(() =>
      wall([
        { offset: 1, width: 1, height: 2 },
        { offset: 1.5, width: 1, height: 2 },
      ]),
    ).toThrow(/overlaps/);
  });
});
