import { describe, expect, it } from 'vitest';
import { elmStreet } from '../src/data/levels/elm-street';
import { wallBoxes } from '../src/world/walls';
import { overlapsAny, type Body } from '../src/world/collision';
import { PLAYER } from '../src/player/movement';
import type { Box, Vec2 } from '../src/world/geometry';
import { fixtureBox, fixtureColliders, fixtureHitbox } from '../src/world/fixtures/specs';
import { pickTarget, REACH } from '../src/inspection/targeting';
import { CODEBOOK } from '../src/data/codebook';
import { facing, roomOf } from '../src/inspection/tools/layout';
import { placeLevel } from '../src/inspection/placement';
import { violationsOf } from '../src/inspection/truth';

const level = elmStreet;
const walls = level.walls.flatMap((w) => wallBoxes(w, { height: level.wallHeight, thickness: level.wallThickness }));
const colliders = [...walls, ...fixtureColliders(level.inspectables)];
const targets = level.inspectables.map((d) => ({ id: d.id, box: fixtureHitbox(d) }));

const EPS = 1e-6;
const overlaps = (a: Box, b: Box) =>
  a.minX < b.maxX - EPS && a.maxX > b.minX + EPS &&
  a.minY < b.maxY - EPS && a.maxY > b.minY + EPS &&
  a.minZ < b.maxZ - EPS && a.maxZ > b.minZ + EPS;
const body: Body = { radius: PLAYER.radius, bottom: 0, top: PLAYER.standHeight };

/** Flood-fills walkable grid cells from the spawn point, stepping in small increments. */
function reachableCells(step = 0.1): Set<string> {
  const key = (p: Vec2) => `${Math.round(p.x / step)},${Math.round(p.z / step)}`;
  const seen = new Set<string>([key(level.spawn.pos)]);
  const queue: Vec2[] = [level.spawn.pos];
  while (queue.length > 0) {
    const p = queue.pop()!;
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
      const n = { x: p.x + dx, z: p.z + dz };
      if (n.x < -2 || n.x > 12 || n.z < -2 || n.z > 9) continue; // escaped the house
      const k = key(n);
      if (seen.has(k) || overlapsAny(n, body, colliders)) continue;
      seen.add(k);
      queue.push(n);
    }
  }
  return seen;
}

describe('Elm Street level', () => {
  it('builds walls without errors', () => {
    expect(walls.length).toBeGreaterThan(level.walls.length);
  });

  it('spawns the player in open space', () => {
    expect(overlapsAny(level.spawn.pos, body, colliders)).toBe(false);
  });

  it('every room is reachable from the spawn and the player cannot leave the house', () => {
    const cells = reachableCells();
    const step = 0.1;
    for (const room of level.rooms) {
      const c = { x: (room.min.x + room.max.x) / 2, z: (room.min.z + room.max.z) / 2 };
      expect(cells.has(`${Math.round(c.x / step)},${Math.round(c.z / step)}`), room.name).toBe(true);
    }
    for (const k of cells) {
      const [x, z] = k.split(',').map((n) => Number(n) * step) as [number, number];
      expect(x > 0 && x < 10 && z > 0 && z < 7, `cell ${k} is outside the house`).toBe(true);
    }
  });

  it('has unique inspectable ids', () => {
    const ids = level.inspectables.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('places every fixture inside a room without cutting into walls or other fixtures', () => {
    const boxes = level.inspectables.map((d) => ({ id: d.id, box: fixtureBox(d) }));
    for (const { id, box } of boxes) {
      const cx = (box.minX + box.maxX) / 2;
      const cz = (box.minZ + box.maxZ) / 2;
      const room = level.rooms.find((r) => cx > r.min.x && cx < r.max.x && cz > r.min.z && cz < r.max.z);
      expect(room, `${id} is not inside a room`).toBeDefined();
      expect(box.maxY, `${id} pokes through the ceiling`).toBeLessThanOrEqual(level.wallHeight);
      for (const w of walls) expect(overlaps(box, w), `${id} cuts into a wall`).toBe(false);
      for (const o of boxes) if (o.id !== id) expect(overlaps(box, o.box), `${id} overlaps ${o.id}`).toBe(false);
    }
  });

  it('lets the player aim at a fixture from in front of it', () => {
    // Stand 1 m in front of the kitchen counter outlet at eye height and look straight at it.
    const def = level.inspectables.find((d) => d.id === 'kitchen-counter-outlet')!;
    const eye = { x: def.transform.pos.x, y: 1.6, z: def.transform.pos.z + 1 };
    const to = { x: 0, y: def.transform.pos.y + 0.06 - eye.y, z: -1 };
    const len = Math.hypot(to.x, to.y, to.z);
    const dir = { x: to.x / len, y: to.y / len, z: to.z / len };
    expect(pickTarget(eye, dir, targets, walls)?.id).toBe('kitchen-counter-outlet');
  });

  it('cannot aim at the bathroom outlet through the kitchen wall', () => {
    const def = level.inspectables.find((d) => d.id === 'bath-outlet')!;
    const eye = { x: 4.4, y: def.transform.pos.y + 0.06, z: def.transform.pos.z };
    expect(pickTarget(eye, { x: 1, y: 0, z: 0 }, targets, walls)).toBeNull();
  });

  it('has about 25 inspectables across all four rooms', () => {
    expect(level.inspectables.length).toBeGreaterThanOrEqual(24);
    const rooms = new Set(level.inspectables.map((d) => roomOf(level, d)?.id));
    expect([...rooms].sort()).toEqual(['bathroom', 'hall', 'kitchen', 'utility']);
    expect(level.inspectables.some((d) => d.fixture === 'junction-box')).toBe(true);
  });

  it("can seed every codebook violation of the site's trades", () => {
    const seeded = new Set(level.inspectables.flatMap((d) => (d.candidateDefects ?? []).map((c) => c.violation)));
    const missing = CODEBOOK.filter((v) => level.trades.includes(v.trade))
      .map((v) => v.id)
      .filter((id) => !seeded.has(id));
    expect(missing).toEqual([]);
  });

  it('every candidate defect produces exactly its violation, and nothing on other items', () => {
    const base = placeLevel(level);
    for (const def of level.inspectables) {
      for (const c of def.candidateDefects ?? []) {
        const placed = placeLevel(level, new Map([[def.id, c.apply]]));
        for (const d of placed.level.inspectables) {
          const got = violationsOf(placed.level, d, placed.states.get(d.id)!);
          const want = d.id === def.id ? [c.violation] : violationsOf(base.level, d, base.states.get(d.id)!);
          expect(got, `${def.id} → ${c.violation}, on ${d.id}`).toEqual(want);
        }
      }
    }
  });

  it('keeps shifted fixtures inside their room, on their wall, and clear of walls and other fixtures', () => {
    for (const def of level.inspectables) {
      for (const c of def.candidateDefects ?? []) {
        const placed = placeLevel(level, new Map([[def.id, c.apply]]));
        const moved = placed.level.inspectables.find((d) => d.id === def.id)!;
        if (moved.transform === def.transform) continue;
        expect(roomOf(placed.level, moved), `${def.id} left its room`).toBe(roomOf(level, def));
        // Same wall: unchanged depth along the facing direction.
        const f = facing(def.transform.rotY);
        const depth = (p: { x: number; z: number }) => p.x * f.x + p.z * f.z;
        expect(depth(moved.transform.pos)).toBeCloseTo(depth(def.transform.pos), 9);
        const box = fixtureBox(moved);
        for (const w of walls) expect(overlaps(box, w), `${def.id} shifted into a wall`).toBe(false);
        for (const o of placed.level.inspectables) {
          if (o.id !== def.id) expect(overlaps(box, fixtureBox(o)), `${def.id} shifted onto ${o.id}`).toBe(false);
        }
      }
    }
  });

  it('every item can be aimed at from somewhere the player can stand', () => {
    const cells = reachableCells();
    const step = 0.1;
    const eyes = [PLAYER.standHeight - PLAYER.eyeOffset, PLAYER.crouchHeight - PLAYER.eyeOffset];
    for (const def of level.inspectables) {
      const b = fixtureBox(def);
      const c = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, z: (b.minZ + b.maxZ) / 2 };
      let ok = false;
      for (const k of cells) {
        const [x, z] = k.split(',').map((n) => Number(n) * step) as [number, number];
        if (Math.hypot(x - c.x, z - c.z) > REACH) continue;
        for (const y of eyes) {
          const to = { x: c.x - x, y: c.y - y, z: c.z - z };
          const len = Math.hypot(to.x, to.y, to.z);
          if (len > REACH) continue;
          const dir = { x: to.x / len, y: to.y / len, z: to.z / len };
          if (pickTarget({ x, y, z }, dir, targets, walls)?.id === def.id) ok = true;
        }
        if (ok) break;
      }
      expect(ok, `${def.id} cannot be aimed at`).toBe(true);
    }
  });
});
