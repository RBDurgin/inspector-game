import * as THREE from 'three';

/** Each fixture gets its own materials so hover highlighting tints only that fixture. */
export function mat(color: number, roughness = 0.6, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

/** A box sized w × h × d whose min corner sits at (x0, y0, z0) in the fixture's local frame. */
export function block(
  w: number,
  h: number,
  d: number,
  x0: number,
  y0: number,
  z0: number,
  material: THREE.Material,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x0 + w / 2, y0 + h / 2, z0 + d / 2);
  return m;
}

/** A vertical cylinder standing on y0, centered at (x, z). */
export function cylinder(
  radius: number,
  h: number,
  x: number,
  y0: number,
  z: number,
  material: THREE.Material,
  segments = 24,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, h, segments), material);
  m.position.set(x, y0 + h / 2, z);
  return m;
}
