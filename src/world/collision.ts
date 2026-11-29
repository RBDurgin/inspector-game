import type { Box, Vec2 } from './geometry';

/** The player's collision volume: a vertical cylinder (a capsule simplified for flat floors). */
export interface Body {
  radius: number;
  /** World y of the bottom of the body. */
  bottom: number;
  /** World y of the top of the body. */
  top: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function verticalOverlap(body: Body, box: Box): boolean {
  return body.top > box.minY && body.bottom < box.maxY;
}

/** Returns the position pushed out of `box`, or null if the body does not penetrate it. */
function pushOut(p: Vec2, body: Body, box: Box): Vec2 | null {
  if (!verticalOverlap(body, box)) return null;
  const r = body.radius;
  const cx = clamp(p.x, box.minX, box.maxX);
  const cz = clamp(p.z, box.minZ, box.maxZ);
  const dx = p.x - cx;
  const dz = p.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;

  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    const k = (r - d) / d;
    return { x: p.x + dx * k, z: p.z + dz * k };
  }

  // Center is inside the box: leave by the nearest face.
  const exits = [
    { dist: p.x - box.minX, to: { x: box.minX - r, z: p.z } },
    { dist: box.maxX - p.x, to: { x: box.maxX + r, z: p.z } },
    { dist: p.z - box.minZ, to: { x: p.x, z: box.minZ - r } },
    { dist: box.maxZ - p.z, to: { x: p.x, z: box.maxZ + r } },
  ];
  let best = exits[0]!;
  for (const e of exits) if (e.dist < best.dist) best = e;
  return best.to;
}

/** Pushes the body out of every box it penetrates. A few passes settle corners where two boxes meet. */
export function resolve(p: Vec2, body: Body, boxes: readonly Box[], iterations = 4): Vec2 {
  let cur = p;
  for (let i = 0; i < iterations; i++) {
    let moved = false;
    for (const box of boxes) {
      const out = pushOut(cur, body, box);
      if (out) {
        cur = out;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return cur;
}

/**
 * Moves the body by `delta`, sliding along walls. The move is split into steps no longer than half the
 * radius, so a fast move cannot tunnel through a thin wall.
 */
export function moveAndCollide(p: Vec2, delta: Vec2, body: Body, boxes: readonly Box[]): Vec2 {
  const dist = Math.hypot(delta.x, delta.z);
  const steps = Math.max(1, Math.ceil(dist / (body.radius * 0.5)));
  let cur = p;
  for (let i = 0; i < steps; i++) {
    const next = resolve({ x: cur.x + delta.x / steps, z: cur.z + delta.z / steps }, body, boxes);
    // No valid resolution (e.g. a gap narrower than the body): the step is blocked.
    if (overlapsAny(next, body, boxes, 1e-4)) break;
    cur = next;
  }
  return cur;
}

/** True if the body at `p` penetrates any box by more than `eps`. */
export function overlapsAny(p: Vec2, body: Body, boxes: readonly Box[], eps = 1e-6): boolean {
  const r = body.radius - eps;
  for (const box of boxes) {
    if (!verticalOverlap(body, box)) continue;
    const dx = p.x - clamp(p.x, box.minX, box.maxX);
    const dz = p.z - clamp(p.z, box.minZ, box.maxZ);
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}
