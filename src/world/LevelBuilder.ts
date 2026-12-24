import * as THREE from 'three';
import type { Box } from './geometry';
import type { LevelDef } from './levelTypes';
import { lowCeilingBoxes, wallBoxes } from './walls';
import { frameWall, framingCovers } from './openWalls';
import { boxMesh } from './fixtures/structure';
import { createFixture } from './fixtures';
import { fixtureColliders, fixtureHitbox } from './fixtures/specs';
import { Inspectable } from '../inspection/Inspectable';
import type { PropOverrides } from '../inspection/props';
import { placeLevel } from '../inspection/placement';
import { npcBox } from './npc';
import { mergeSiblingMeshes } from './mergeMeshes';

export interface BuiltLevel {
  /** The level with every item at its effective (state-dependent) position. Tools and truth measure this one. */
  level: LevelDef;
  root: THREE.Group;
  /** Movement colliders: walls, the space above low ceilings, solid fixtures, and the contractor. */
  colliders: Box[];
  /** Wall boxes only; these block the interaction raycast. */
  walls: Box[];
  inspectables: Inspectable[];
  /** Each room's ceiling light, by room id (`setRoomLight` turns one on or off). */
  roomLights: Map<string, RoomLight>;
}

/** A room's ceiling light: the light itself and the lamp's glowing lens. */
export interface RoomLight {
  light: THREE.PointLight;
  lens: THREE.MeshStandardMaterial;
  /** The light's strength when it's on. */
  intensity: number;
}

const LENS_GLOW = 1.4;

export function setRoomLight(r: RoomLight, on: boolean): void {
  // Dimmed, not hidden: changing the number of visible lights makes three.js switch every material's shader.
  r.light.intensity = on ? r.intensity : 0;
  r.lens.emissiveIntensity = on ? LENS_GLOW : 0;
}

const SLAB = 0.05;

export interface BuildOptions {
  debug?: boolean;
  /** Per-item prop overrides from the seeded defects. */
  overrides?: ReadonlyMap<string, PropOverrides>;
}

/** Turns level data into meshes, lights, and colliders. */
export function buildLevel(level: LevelDef, opts: BuildOptions = {}): BuiltLevel {
  const root = new THREE.Group();
  root.name = level.id;
  const colliders: Box[] = [];

  // Ground outside the house, visible through the windows.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: 0x5d7a45, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.06;
  root.add(ground);

  const roomLights = new Map<string, RoomLight>();
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.95 });
  for (const room of level.rooms) {
    const ceiling = room.ceilingHeight ?? level.wallHeight;
    const floorMat = new THREE.MeshStandardMaterial({ color: room.floorColor, roughness: 0.85 });
    const floor = boxMesh(
      { minX: room.min.x, maxX: room.max.x, minY: -SLAB, maxY: 0, minZ: room.min.z, maxZ: room.max.z },
      floorMat,
    );
    floor.name = `floor:${room.id}`;
    root.add(floor);
    root.add(
      boxMesh(
        { minX: room.min.x, maxX: room.max.x, minY: ceiling, maxY: ceiling + SLAB, minZ: room.min.z, maxZ: room.max.z },
        ceilingMat,
      ),
    );

    // One ceiling light per room, sized to its area, under a flush-mount lamp whose lens glows while it's on.
    const area = (room.max.x - room.min.x) * (room.max.z - room.min.z);
    const cx = (room.min.x + room.max.x) / 2;
    const cz = (room.min.z + room.max.z) / 2;
    const light = new THREE.PointLight(0xfff1dc, 2 + area * 0.45, 0, 2);
    light.position.set(cx, ceiling - 0.25, cz);
    root.add(light);
    const lens = new THREE.MeshStandardMaterial({ color: 0xf6f1e4, emissive: 0xfff1dc, roughness: 0.4 });
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.06, 24), lens);
    lamp.name = `lamp:${room.id}`;
    lamp.position.set(cx, ceiling - 0.03, cz);
    // A rough-in site has no fixtures hung yet: just the light.
    if (!level.openWalls) root.add(lamp);
    const entry = { light, lens, intensity: light.intensity };
    setRoomLight(entry, true);
    roomLights.set(room.id, entry);
  }

  const defaults = { height: level.wallHeight, thickness: level.wallThickness };
  const placed = placeLevel(level, opts.overrides);
  const wallMats = new Map<number, THREE.MeshStandardMaterial>();
  const lumberMat = new THREE.MeshStandardMaterial({ color: 0xd9b98a, roughness: 0.85 });
  const osbMat = new THREE.MeshStandardMaterial({ color: 0xb8925a, roughness: 0.95 });
  const covers = level.openWalls ? framingCovers(placed.level.inspectables, level.wallThickness) : [];
  for (const wall of level.walls) {
    const boxes = wallBoxes(wall, defaults);
    colliders.push(...boxes);
    if (level.openWalls && !wall.solid) {
      const frame = frameWall(level, wall, covers);
      for (const m of frame.members) root.add(boxMesh(m, lumberMat));
      for (const s of frame.sheathing) root.add(boxMesh(s, osbMat));
      continue;
    }
    const color = wall.color ?? level.wallColor;
    let mat = wallMats.get(color);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
      wallMats.set(color, mat);
    }
    for (const box of boxes) root.add(boxMesh(box, mat));
  }
  const walls = [...colliders];
  colliders.push(...lowCeilingBoxes(level));

  const inspectables: Inspectable[] = [];
  for (const def of placed.level.inspectables) {
    const state = placed.states.get(def.id)!;
    const { object: obj, access } = createFixture(state);
    obj.name = `inspectable:${def.id}`;
    obj.position.set(def.transform.pos.x, def.transform.pos.y, def.transform.pos.z);
    obj.rotation.y = THREE.MathUtils.degToRad(def.transform.rotY ?? 0);
    root.add(obj);
    inspectables.push(new Inspectable(def, state, obj, fixtureHitbox(def), access));
  }
  colliders.push(...fixtureColliders(placed.level.inspectables));
  // The contractor's figure is built by the Game (it knows who they are); their body blocks movement here.
  colliders.push(npcBox(level.contractor));

  const moving = inspectables.flatMap((i) =>
    i.access ? [...i.access.movers.map((m) => m.node), ...(i.access.glow ? [i.access.glow] : [])] : [],
  );
  mergeSiblingMeshes(root, new Set(moving));

  if (opts.debug) {
    for (const i of inspectables) {
      const b = i.hitbox;
      root.add(
        new THREE.Box3Helper(
          new THREE.Box3(new THREE.Vector3(b.minX, b.minY, b.minZ), new THREE.Vector3(b.maxX, b.maxY, b.maxZ)),
          0x33ccff,
        ),
      );
    }
    for (const c of colliders) {
      const helper = new THREE.Box3Helper(
        new THREE.Box3(new THREE.Vector3(c.minX, c.minY, c.minZ), new THREE.Vector3(c.maxX, c.maxY, c.maxZ)),
        0xff3366,
      );
      root.add(helper);
    }
  }

  return { level: placed.level, root, colliders, walls, inspectables, roomLights };
}
