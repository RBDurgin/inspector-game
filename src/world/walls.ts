import type { Box } from './geometry';
import type { LevelDef, WallDef } from './levelTypes';

export interface WallDefaults {
  height: number;
  thickness: number;
}

/**
 * Splits a wall into solid boxes around its openings. Each box is used both as a mesh and as a collider.
 * The wall extends half its thickness past each end, so perpendicular walls meet without a gap at corners.
 */
export function wallBoxes(wall: WallDef, defaults: WallDefaults): Box[] {
  const height = wall.height ?? defaults.height;
  const t = wall.thickness ?? defaults.thickness;
  const { from, to } = wall;

  let axis: 'x' | 'z';
  if (from.z === to.z && from.x !== to.x) axis = 'x';
  else if (from.x === to.x && from.z !== to.z) axis = 'z';
  else throw new Error(`Wall must be axis-aligned with non-zero length: ${JSON.stringify(wall)}`);

  const start = from[axis];
  const sign = Math.sign(to[axis] - start);
  const length = Math.abs(to[axis] - start);
  const perp = axis === 'x' ? from.z : from.x;

  const openings = [...(wall.openings ?? [])].sort((a, b) => a.offset - b.offset);
  let cursor = -t / 2;
  const boxes: Box[] = [];

  // u is the distance along the wall from `from`; v is height.
  const push = (u0: number, u1: number, v0: number, v1: number): void => {
    if (u1 - u0 <= 1e-9 || v1 - v0 <= 1e-9) return;
    const a = start + sign * u0;
    const b = start + sign * u1;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    boxes.push(
      axis === 'x'
        ? { minX: lo, maxX: hi, minY: v0, maxY: v1, minZ: perp - t / 2, maxZ: perp + t / 2 }
        : { minX: perp - t / 2, maxX: perp + t / 2, minY: v0, maxY: v1, minZ: lo, maxZ: hi },
    );
  };

  for (const o of openings) {
    const sill = o.sill ?? 0;
    const u0 = o.offset - o.width / 2;
    const u1 = o.offset + o.width / 2;
    if (u0 < 0 || u1 > length) throw new Error(`Opening at offset ${o.offset} does not fit in wall of length ${length}`);
    if (u0 < cursor) throw new Error(`Opening at offset ${o.offset} overlaps the previous opening`);
    if (sill + o.height > height) throw new Error(`Opening at offset ${o.offset} is taller than the wall`);
    push(cursor, u0, 0, height); // solid run before the opening
    push(u0, u1, 0, sill); // below a window
    push(u0, u1, sill + o.height, height); // header above
    cursor = u1;
  }
  push(cursor, length + t / 2, 0, height);
  return boxes;
}

/**
 * Solid space above each low-ceilinged room (a crawlspace): from its ceiling up to the wall height, over the room's
 * footprint. These block movement only, so a standing player can't walk in or stand up there.
 */
export function lowCeilingBoxes(level: LevelDef): Box[] {
  return level.rooms
    .filter((r) => r.ceilingHeight !== undefined && r.ceilingHeight < level.wallHeight)
    .map((r) => ({
      minX: r.min.x,
      maxX: r.max.x,
      minY: r.ceilingHeight!,
      maxY: level.wallHeight,
      minZ: r.min.z,
      maxZ: r.max.z,
    }));
}
