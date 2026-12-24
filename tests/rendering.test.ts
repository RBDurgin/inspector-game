import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SITES } from '../src/data/levels';
import { buildLevel, setRoomLight } from '../src/world/LevelBuilder';
import { mergeSiblingMeshes } from '../src/world/mergeMeshes';
import { block, mat } from '../src/world/fixtures/parts';

const meshesIn = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) out.push(o);
  });
  return out;
};
const triangles = (root: THREE.Object3D): number =>
  meshesIn(root).reduce((n, m) => n + (m.geometry as THREE.BufferGeometry).index!.count / 3, 0);

describe('merging sibling meshes', () => {
  const build = () => {
    const a = mat(0x111111);
    const b = mat(0x222222);
    const root = new THREE.Group();
    const door = new THREE.Group();
    door.position.x = 2;
    door.add(block(1, 1, 1, 0, 0, 0, a), block(1, 1, 1, 1, 0, 0, a));
    const named = block(1, 1, 1, 0, 5, 0, a);
    named.name = 'lamp';
    const mover = block(1, 1, 1, 0, 7, 0, a);
    root.add(door, block(1, 2, 1, 0, 0, 0, a), block(1, 1, 3, 4, 0, 0, a), block(1, 1, 1, 0, 0, 0, b), named, mover);
    return { root, door, named, mover };
  };

  it('joins same-material siblings without changing the geometry drawn', () => {
    const { root, door, named, mover } = build();
    const count = triangles(root);
    const bounds = new THREE.Box3().setFromObject(root);
    mergeSiblingMeshes(root, new Set([mover]));
    // Two in the door, then: the merged pair, the other material, the named mesh, and the mover.
    expect(meshesIn(root)).toHaveLength(5);
    expect(door.children).toHaveLength(1);
    expect(named.parent).toBe(root);
    expect(mover.parent).toBe(root);
    expect(triangles(root)).toBe(count);
    expect(new THREE.Box3().setFromObject(root)).toEqual(bounds);
  });

  it('leaves moving parents movable', () => {
    const { root, door } = build();
    mergeSiblingMeshes(root);
    door.position.x = 10;
    expect(new THREE.Box3().setFromObject(door).min.x).toBeCloseTo(10);
  });
});

describe.each(SITES)('$name rendering', (level) => {
  const built = buildLevel(level);

  it('keeps draw calls down', () => {
    expect(meshesIn(built.root).length).toBeLessThan(200);
  });

  it('keeps every door, cover, and flame in the scene', () => {
    for (const { access } of built.inspectables) {
      for (const node of [...(access?.movers.map((m) => m.node) ?? []), ...(access?.glow ? [access.glow] : [])]) {
        let top: THREE.Object3D = node;
        while (top.parent) top = top.parent;
        expect(top).toBe(built.root);
      }
    }
  });

  it('turns room lights off and on without changing how many there are', () => {
    for (const lamp of built.roomLights.values()) {
      const on = lamp.light.intensity;
      expect(on).toBeGreaterThan(0);
      setRoomLight(lamp, false);
      expect(lamp.light.intensity).toBe(0);
      expect(lamp.light.visible).toBe(true);
      setRoomLight(lamp, true);
      expect(lamp.light.intensity).toBe(on);
    }
  });
});
