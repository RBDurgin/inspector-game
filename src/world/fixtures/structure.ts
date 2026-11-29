import * as THREE from 'three';
import type { Box } from '../geometry';

/** A solid box mesh filling an AABB (walls, slabs). */
export function boxMesh(box: Box, material: THREE.Material): THREE.Mesh {
  const sx = box.maxX - box.minX;
  const sy = box.maxY - box.minY;
  const sz = box.maxZ - box.minZ;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  mesh.position.set(box.minX + sx / 2, box.minY + sy / 2, box.minZ + sz / 2);
  return mesh;
}
