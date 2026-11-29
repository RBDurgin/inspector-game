import * as THREE from 'three';
import type { Box } from './geometry';
import type { LevelDef } from './levelTypes';
import { wallBoxes } from './walls';
import { boxMesh } from './fixtures/structure';

export interface BuiltLevel {
  root: THREE.Group;
  colliders: Box[];
}

const SLAB = 0.05;

/** Turns level data into meshes, lights, and colliders. */
export function buildLevel(level: LevelDef, opts: { debug?: boolean } = {}): BuiltLevel {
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

    // One ceiling light per room, sized to its area.
    const area = (room.max.x - room.min.x) * (room.max.z - room.min.z);
    const light = new THREE.PointLight(0xfff1dc, 2 + area * 0.45, 0, 2);
    light.position.set((room.min.x + room.max.x) / 2, ceiling - 0.25, (room.min.z + room.max.z) / 2);
    root.add(light);
  }

  const defaults = { height: level.wallHeight, thickness: level.wallThickness };
  const wallMats = new Map<number, THREE.MeshStandardMaterial>();
  for (const wall of level.walls) {
    const color = wall.color ?? level.wallColor;
    let mat = wallMats.get(color);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
      wallMats.set(color, mat);
    }
    for (const box of wallBoxes(wall, defaults)) {
      root.add(boxMesh(box, mat));
      colliders.push(box);
    }
  }

  if (opts.debug) {
    for (const c of colliders) {
      const helper = new THREE.Box3Helper(
        new THREE.Box3(new THREE.Vector3(c.minX, c.minY, c.minZ), new THREE.Vector3(c.maxX, c.maxY, c.maxZ)),
        0xff3366,
      );
      root.add(helper);
    }
  }

  return { root, colliders };
}
