import { describe, expect, it } from 'vitest';
import { elmStreet } from '../src/data/levels/elm-street';
import { wallBoxes } from '../src/world/walls';
import { overlapsAny, type Body } from '../src/world/collision';
import { PLAYER } from '../src/player/movement';
import type { Vec2 } from '../src/world/geometry';

const level = elmStreet;
const colliders = level.walls.flatMap((w) =>
  wallBoxes(w, { height: level.wallHeight, thickness: level.wallThickness }),
);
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
    expect(colliders.length).toBeGreaterThan(level.walls.length);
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
});
