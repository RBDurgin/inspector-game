// Shared checks every job site must pass. `tests/levels.test.ts` runs them against each site in `SITES`.
import { describe, expect, it } from 'vitest';
import { wallBoxes, lowCeilingBoxes } from '../src/world/walls';
import { overlapsAny, type Body } from '../src/world/collision';
import { PLAYER } from '../src/player/movement';
import type { Box, Vec2 } from '../src/world/geometry';
import type { LevelDef, RoomDef } from '../src/world/levelTypes';
import { fixtureBox, fixtureColliders, fixtureHitbox } from '../src/world/fixtures/specs';
import { pickTarget, REACH } from '../src/inspection/targeting';
import { CODEBOOK, FIXTURE_TRADE } from '../src/data/codebook';
import { facing, roomOf } from '../src/inspection/tools/layout';
import { placeLevel } from '../src/inspection/placement';
import { violationsOf } from '../src/inspection/truth';
import { buildBriefing } from '../src/inspection/briefing';
import { NPC_SIZE, NPC_TARGET_ID, npcBox, npcHitbox } from '../src/world/npc';
import { contractorFor } from '../src/data/contractors';
import { Box3 } from 'three';
import { createFixture } from '../src/world/fixtures';
import { resolveFixture } from '../src/inspection/props';
import { hasAccess } from '../src/inspection/access';

const EPS = 1e-6;
const STEP = 0.1;

export const overlaps = (a: Box, b: Box): boolean =>
  a.minX < b.maxX - EPS && a.maxX > b.minX + EPS &&
  a.minY < b.maxY - EPS && a.maxY > b.minY + EPS &&
  a.minZ < b.maxZ - EPS && a.maxZ > b.minZ + EPS;

const body = (crouched: boolean): Body => ({
  radius: PLAYER.radius,
  bottom: 0,
  top: crouched ? PLAYER.crouchHeight : PLAYER.standHeight,
});

const inRoom = (r: RoomDef, p: Vec2, grow = 0): boolean =>
  p.x > r.min.x - grow && p.x < r.max.x + grow && p.z > r.min.z - grow && p.z < r.max.z + grow;

/** Colliders, occluders, and aim targets the way `buildLevel` and the Game make them (unplaced, base props). */
export function levelGeometry(level: LevelDef) {
  const walls = level.walls.flatMap((w) => wallBoxes(w, { height: level.wallHeight, thickness: level.wallThickness }));
  const colliders = [
    ...walls,
    ...lowCeilingBoxes(level),
    ...fixtureColliders(level.inspectables),
    npcBox(level.contractor),
  ];
  const targets = [
    ...level.inspectables.map((d) => ({ id: d.id, box: fixtureHitbox(d) })),
    { id: NPC_TARGET_ID, box: npcHitbox(level.contractor) },
  ];
  return { walls, colliders, targets };
}

/** Flood-fills walkable grid cells from the spawn, standing or crouched. Cells are [x, z] in meters. */
export function reachableCells(level: LevelDef, crouched: boolean): Vec2[] {
  const { colliders } = levelGeometry(level);
  const b = body(crouched);
  const minX = Math.min(...level.rooms.map((r) => r.min.x)) - 2;
  const maxX = Math.max(...level.rooms.map((r) => r.max.x)) + 2;
  const minZ = Math.min(...level.rooms.map((r) => r.min.z)) - 2;
  const maxZ = Math.max(...level.rooms.map((r) => r.max.z)) + 2;
  const key = (i: number, j: number) => `${i},${j}`;
  const start = [Math.round(level.spawn.pos.x / STEP), Math.round(level.spawn.pos.z / STEP)] as const;
  const seen = new Set<string>([key(...start)]);
  const out: Vec2[] = [];
  const queue: (readonly [number, number])[] = [start];
  while (queue.length > 0) {
    const [i, j] = queue.pop()!;
    out.push({ x: i * STEP, z: j * STEP });
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ni = i + di;
      const nj = j + dj;
      const p = { x: ni * STEP, z: nj * STEP };
      if (p.x < minX || p.x > maxX || p.z < minZ || p.z > maxZ) continue; // escaped the house
      const k = key(ni, nj);
      if (seen.has(k) || overlapsAny(p, b, colliders)) continue;
      seen.add(k);
      queue.push([ni, nj]);
    }
  }
  return out;
}

/** Registers the shared level tests for one site. */
export function levelChecks(level: LevelDef): void {
  const { walls, colliders, targets } = levelGeometry(level);
  // Computed lazily and shared: the flood fills are the slow part.
  let cache: { stand: Vec2[]; crouch: Vec2[] } | undefined;
  const cells = () => (cache ??= { stand: reachableCells(level, false), crouch: reachableCells(level, true) });

  describe(`${level.name} (shared level checks)`, () => {
    it('builds walls and spawns the player standing in open space', () => {
      expect(walls.length).toBeGreaterThanOrEqual(level.walls.length);
      expect(overlapsAny(level.spawn.pos, body(false), colliders)).toBe(false);
    });

    it('every room is reachable, crouching where the ceiling is low, and the player cannot leave the house', () => {
      const { stand, crouch } = cells();
      for (const room of level.rooms) {
        expect(crouch.some((p) => inRoom(room, p)), `${room.name} is unreachable`).toBe(true);
        const low = room.ceilingHeight !== undefined && room.ceilingHeight < PLAYER.standHeight;
        expect(stand.some((p) => inRoom(room, p)), `${room.name}: standing reachability`).toBe(!low);
      }
      // Doorway cells sit on a wall line, so rooms are grown by half a wall.
      const grow = level.wallThickness / 2 + EPS;
      for (const p of crouch) {
        expect(level.rooms.some((r) => inRoom(r, p, grow)), `cell ${p.x},${p.z} is outside the house`).toBe(true);
      }
    });

    it('has unique inspectable ids', () => {
      const ids = level.inspectables.map((d) => d.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('places every fixture inside a room, under its ceiling, clear of walls and other fixtures', () => {
      const boxes = level.inspectables.map((d) => ({ id: d.id, box: fixtureBox(d) }));
      for (const { id, box } of boxes) {
        const c = { x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 };
        const room = level.rooms.find((r) => inRoom(r, c));
        expect(room, `${id} is not inside a room`).toBeDefined();
        expect(box.maxY, `${id} pokes through the ceiling`).toBeLessThanOrEqual(
          (room!.ceilingHeight ?? level.wallHeight) + EPS,
        );
        for (const w of walls) expect(overlaps(box, w), `${id} cuts into a wall`).toBe(false);
        for (const o of boxes) if (o.id !== id) expect(overlaps(box, o.box), `${id} overlaps ${o.id}`).toBe(false);
      }
    });

    it('swings every door and cover open clear of walls and other fixtures', () => {
      for (const def of level.inspectables.filter((d) => hasAccess(d.fixture))) {
        const { object, access } = createFixture(resolveFixture(def));
        object.position.set(def.transform.pos.x, def.transform.pos.y, def.transform.pos.z);
        object.rotation.y = ((def.transform.rotY ?? 0) * Math.PI) / 180;
        for (const m of access!.movers) {
          m.node.rotation.y += m.dRotY ?? 0;
          if (m.dPos) m.node.position.add({ x: m.dPos.x, y: m.dPos.y, z: m.dPos.z });
        }
        object.updateMatrixWorld(true);
        for (const m of access!.movers) {
          const b = new Box3().setFromObject(m.node);
          const box = { minX: b.min.x, minY: b.min.y, minZ: b.min.z, maxX: b.max.x, maxY: b.max.y, maxZ: b.max.z };
          for (const w of walls) expect(overlaps(box, w), `${def.id}'s ${m.node.name} opens into a wall`).toBe(false);
          for (const o of level.inspectables) {
            if (o.id === def.id) continue;
            expect(overlaps(box, fixtureBox(o)), `${def.id}'s ${m.node.name} opens into ${o.id}`).toBe(false);
          }
        }
      }
    });

    it("lists exactly the trades of its fixtures, and can seed every codebook violation of those trades", () => {
      const used = new Set(level.inspectables.map((d) => FIXTURE_TRADE[d.fixture]));
      expect([...level.trades].sort()).toEqual([...used].sort());
      const seeded = new Set(level.inspectables.flatMap((d) => (d.candidateDefects ?? []).map((c) => c.violation)));
      const missing = CODEBOOK.filter((v) => level.trades.includes(v.trade))
        .map((v) => v.id)
        .filter((id) => !seeded.has(id));
      expect(missing).toEqual([]);
    });

    it('starts clean: no item has a violation before the seed applies defects', () => {
      const base = placeLevel(level);
      for (const d of base.level.inspectables) expect(violationsOf(base.level, d, base.states.get(d.id)!), d.id).toEqual([]);
    });

    it('every candidate defect produces exactly its violation, and nothing on other items', () => {
      for (const def of level.inspectables) {
        for (const c of def.candidateDefects ?? []) {
          expect(CODEBOOK.find((v) => v.id === c.violation)?.trade, `${def.id} ${c.violation}`).toBe(
            FIXTURE_TRADE[def.fixture],
          );
          const placed = placeLevel(level, new Map([[def.id, c.apply]]));
          for (const d of placed.level.inspectables) {
            const got = violationsOf(placed.level, d, placed.states.get(d.id)!);
            expect(got, `${def.id} → ${c.violation}, on ${d.id}`).toEqual(d.id === def.id ? [c.violation] : []);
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

    it('every item can be aimed at from somewhere the player can stand or crouch', () => {
      const { stand, crouch } = cells();
      const spots = [
        { cells: stand, eye: PLAYER.standHeight - PLAYER.eyeOffset },
        { cells: crouch, eye: PLAYER.crouchHeight - PLAYER.eyeOffset },
      ];
      for (const def of level.inspectables) {
        const b = fixtureBox(def);
        const c = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, z: (b.minZ + b.maxZ) / 2 };
        const ok = spots.some(({ cells: cs, eye: y }) =>
          cs.some(({ x, z }) => {
            const to = { x: c.x - x, y: c.y - y, z: c.z - z };
            const len = Math.hypot(to.x, to.y, to.z);
            if (len > REACH) return false;
            const dir = { x: to.x / len, y: to.y / len, z: to.z / len };
            return pickTarget({ x, y, z }, dir, targets, walls)?.id === def.id;
          }),
        );
        expect(ok, `${def.id} cannot be aimed at`).toBe(true);
      }
    });

    it('has a contractor standing in a room, clear of walls and fixtures, who can be talked to', () => {
      const c = contractorFor(level.id);
      expect(c, 'no contractor in data/contractors.ts').toBeDefined();
      expect(c!.company).toBe(level.briefing.contractor);
      const box = npcBox(level.contractor);
      const room = level.rooms.find((r) => inRoom(r, level.contractor.pos));
      expect(room, 'the contractor is not inside a room').toBeDefined();
      expect(room!.ceilingHeight ?? level.wallHeight).toBeGreaterThanOrEqual(NPC_SIZE.h);
      for (const w of walls) expect(overlaps(box, w), 'the contractor stands in a wall').toBe(false);
      for (const d of level.inspectables) expect(overlaps(box, fixtureBox(d)), `the contractor is on ${d.id}`).toBe(false);
      const eye = PLAYER.standHeight - PLAYER.eyeOffset;
      const chest = { x: level.contractor.pos.x, y: 1.3, z: level.contractor.pos.z };
      const talkable = cells().stand.some(({ x, z }) => {
        const to = { x: chest.x - x, y: chest.y - eye, z: chest.z - z };
        const len = Math.hypot(to.x, to.y, to.z);
        if (len > REACH) return false;
        const dir = { x: to.x / len, y: to.y / len, z: to.z / len };
        return pickTarget({ x, y: eye, z }, dir, targets, walls)?.id === NPC_TARGET_ID;
      });
      expect(talkable).toBe(true);
    });

    it("the briefing counts every item once, under the site's trades", () => {
      const b = buildBriefing(level, 1, 'normal');
      expect(b.total).toBe(level.inspectables.length);
      expect(b.trades).toEqual(level.trades);
      const sum = b.rooms.reduce((n, r) => n + level.trades.reduce((m, t) => m + r.counts[t], 0), 0);
      expect(sum).toBe(level.inspectables.length);
      for (const r of b.rooms) {
        const room = level.rooms.find((x) => x.name === r.name)!;
        const items = level.inspectables.filter((d) => roomOf(level, d) === room);
        for (const t of level.trades) {
          expect(r.counts[t], `${r.name} ${t}`).toBe(items.filter((d) => FIXTURE_TRADE[d.fixture] === t).length);
        }
      }
    });
  });
}
