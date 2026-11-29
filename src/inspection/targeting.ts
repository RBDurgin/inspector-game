// Pure ray picking for the center-screen reticle (no three.js).
import type { Box, Vec3 } from '../world/geometry';

/** How far the inspector can reach to inspect something, in meters. */
export const REACH = 2.2;

/**
 * Distance along a ray to the first point inside `box` (slab method), or null if it misses.
 * `dir` need not be normalized; the result is in units of `dir`'s length. A ray starting inside returns 0.
 */
export function rayBox(origin: Vec3, dir: Vec3, box: Box): number | null {
  let tMin = 0;
  let tMax = Infinity;
  const axes = [
    [origin.x, dir.x, box.minX, box.maxX],
    [origin.y, dir.y, box.minY, box.maxY],
    [origin.z, dir.z, box.minZ, box.maxZ],
  ] as const;
  for (const [o, d, lo, hi] of axes) {
    if (d === 0) {
      if (o < lo || o > hi) return null;
      continue;
    }
    let t0 = (lo - o) / d;
    let t1 = (hi - o) / d;
    if (t0 > t1) [t0, t1] = [t1, t0];
    tMin = Math.max(tMin, t0);
    tMax = Math.min(tMax, t1);
    if (tMin > tMax) return null;
  }
  return tMin;
}

export interface Target {
  id: string;
  box: Box;
}

export interface Pick {
  id: string;
  distance: number;
}

/**
 * The inspectable the player is aiming at: the nearest target hit by the ray, provided nothing in `occluders`
 * (walls) is closer and it is within `reach`. `dir` must be normalized so distances are in meters.
 */
export function pickTarget(
  origin: Vec3,
  dir: Vec3,
  targets: readonly Target[],
  occluders: readonly Box[],
  reach = REACH,
): Pick | null {
  let best: Pick | null = null;
  for (const t of targets) {
    const d = rayBox(origin, dir, t.box);
    if (d !== null && d <= reach && (best === null || d < best.distance)) best = { id: t.id, distance: d };
  }
  if (best === null) return null;
  for (const o of occluders) {
    const d = rayBox(origin, dir, o);
    if (d !== null && d < best.distance) return null;
  }
  return best;
}
