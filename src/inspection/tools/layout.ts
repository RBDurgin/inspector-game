// Pure layout math for the tape measure: which room an item is in, which wall it is on, and distances along it.
import type { Box, Vec2 } from '../../world/geometry';
import type { InspectableDef, LevelDef, RoomDef } from '../../world/levelTypes';
import { fixtureBox, quarterTurn } from '../../world/fixtures/specs';

/** The direction a fixture's front faces, in the xz plane (rotation.y about +Y applied to local +z). */
export function facing(rotYDeg = 0): Vec2 {
  switch (quarterTurn(rotYDeg)) {
    case 0:
      return { x: 0, z: 1 };
    case 90:
      return { x: 1, z: 0 };
    case 180:
      return { x: 0, z: -1 };
    case 270:
      return { x: -1, z: 0 };
  }
}

/** To the right of someone standing in front of the fixture and looking at it. */
export function viewerRight(rotYDeg = 0): Vec2 {
  const f = facing(rotYDeg);
  return { x: f.z, z: -f.x };
}

export function roomAt(level: LevelDef, p: Vec2): RoomDef | undefined {
  return level.rooms.find((r) => p.x > r.min.x && p.x < r.max.x && p.z > r.min.z && p.z < r.max.z);
}

/** The room an item sits in, judged from a point just in front of it (its back may lie on the wall line). */
export function roomOf(level: LevelDef, def: InspectableDef): RoomDef | undefined {
  const f = facing(def.transform.rotY);
  const { x, z } = def.transform.pos;
  return roomAt(level, { x: x + f.x * 0.15, z: z + f.z * 0.15 });
}

const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.z * b.z;

/** The item's position along its wall, measured in the viewer-right direction. */
const along = (def: InspectableDef): number =>
  dot({ x: def.transform.pos.x, z: def.transform.pos.z }, viewerRight(def.transform.rotY));

/** Where the item's wall ends on the viewer's left and right, at the inner wall faces. */
function wallEnds(level: LevelDef, room: RoomDef, def: InspectableDef): { left: number; right: number } {
  const half = level.wallThickness / 2;
  const right = viewerRight(def.transform.rotY);
  // The wall runs along the axis `right` points along; project the room's inner faces onto it.
  const a = right.x !== 0 ? room.min.x + half : room.min.z + half;
  const b = right.x !== 0 ? room.max.x - half : room.max.z - half;
  const sign = right.x !== 0 ? right.x : right.z;
  const ends = [a * sign, b * sign];
  return { left: Math.min(...ends), right: Math.max(...ends) };
}

export type GapEnd = 'receptacle' | 'corner';

export interface Gap {
  distance: number;
  to: GapEnd;
}

/**
 * Distances from a wall-mounted item to the next item of the same kind on the same wall in each direction,
 * or to the wall's corner when there is none. Doorways don't break the run (a simplification).
 */
export function neighborGaps(level: LevelDef, def: InspectableDef): { left: Gap; right: Gap } | null {
  const room = roomOf(level, def);
  if (!room) return null;
  const rot = quarterTurn(def.transform.rotY ?? 0);
  const f = facing(rot);
  const depth = (d: InspectableDef) => dot({ x: d.transform.pos.x, z: d.transform.pos.z }, f);
  const peers = level.inspectables.filter(
    (o) =>
      o.id !== def.id &&
      o.fixture === def.fixture &&
      quarterTurn(o.transform.rotY ?? 0) === rot &&
      Math.abs(depth(o) - depth(def)) < 0.05 &&
      roomOf(level, o) === room,
  );
  const s = along(def);
  const ends = wallEnds(level, room, def);
  const rightPeers = peers.map(along).filter((p) => p > s);
  const leftPeers = peers.map(along).filter((p) => p < s);
  const right: Gap = rightPeers.length
    ? { distance: Math.min(...rightPeers) - s, to: 'receptacle' }
    : { distance: ends.right - s, to: 'corner' };
  const left: Gap = leftPeers.length
    ? { distance: s - Math.max(...leftPeers), to: 'receptacle' }
    : { distance: s - ends.left, to: 'corner' };
  return { left, right };
}

/** Horizontal distance from a point to a box's footprint (0 if inside). */
export function distanceToFootprint(p: Vec2, b: Box): number {
  const dx = Math.max(b.minX - p.x, 0, p.x - b.maxX);
  const dz = Math.max(b.minZ - p.z, 0, p.z - b.maxZ);
  return Math.hypot(dx, dz);
}

/** Horizontal distance from the item to the nearest sink in the same room, or null if the room has none. */
export function nearestSinkDistance(level: LevelDef, def: InspectableDef): number | null {
  const room = roomOf(level, def);
  const p = { x: def.transform.pos.x, z: def.transform.pos.z };
  const sinks = level.inspectables.filter((o) => o.fixture === 'sink' && room && roomOf(level, o) === room);
  if (sinks.length === 0) return null;
  return Math.min(...sinks.map((s) => distanceToFootprint(p, fixtureBox(s))));
}

/** Distance from the item's centerline to the nearest side wall of its room, along the wall it backs onto. */
export function centerlineToSideWall(level: LevelDef, def: InspectableDef): number | null {
  const room = roomOf(level, def);
  if (!room) return null;
  const s = along(def);
  const ends = wallEnds(level, room, def);
  return Math.min(s - ends.left, ends.right - s);
}
