import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Cuts draw calls: under every node, sibling meshes that share a material become one mesh. Anything that has to be
 * found or moved on its own stays as it is: named meshes, meshes with children, and the nodes in `keep`. Siblings
 * under a moving parent (a door) merge with each other and still move with it.
 */
export function mergeSiblingMeshes(root: THREE.Object3D, keep: ReadonlySet<THREE.Object3D> = new Set()): void {
  const parents: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.children.length > 1) parents.push(o);
  });
  for (const parent of parents) {
    const groups = new Map<THREE.Material, THREE.Mesh[]>();
    for (const child of parent.children) {
      if (!(child instanceof THREE.Mesh) || child.name || child.children.length || !child.visible) continue;
      if (keep.has(child) || Array.isArray(child.material)) continue;
      const group = groups.get(child.material as THREE.Material);
      if (group) group.push(child);
      else groups.set(child.material as THREE.Material, [child]);
    }
    for (const [material, meshes] of groups) {
      if (meshes.length < 2) continue;
      const geometries = meshes.map((m) => {
        m.updateMatrix();
        return (m.geometry as THREE.BufferGeometry).clone().applyMatrix4(m.matrix);
      });
      const merged = mergeGeometries(geometries);
      for (const g of geometries) g.dispose();
      // Mismatched attributes can't merge; leave those meshes as they were.
      if (!merged) continue;
      for (const m of meshes) {
        parent.remove(m);
        m.geometry.dispose();
      }
      parent.add(new THREE.Mesh(merged, material));
    }
  }
}
