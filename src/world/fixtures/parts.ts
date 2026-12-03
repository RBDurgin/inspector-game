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

/** A horizontal cylinder along local z, from z0 to z0 + length, centered at (x, y). */
export function zRod(radius: number, length: number, x: number, y: number, z0: number, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12), material);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z0 + length / 2);
  return m;
}

/** A horizontal cylinder along local x, from x0 to x0 + length, centered at (y, z). */
export function xRod(radius: number, length: number, x0: number, y: number, z: number, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12), material);
  m.rotation.z = Math.PI / 2;
  m.position.set(x0 + length / 2, y, z);
  return m;
}

/**
 * A half-circle pipe bend in the local y–z plane, centered at (x, y, z) with bend radius `r`: its two ends sit at
 * z ± r. It hangs down (a trap's U) unless `up` is set (an inverted bend).
 */
export function uBend(
  r: number,
  tube: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material,
  up = false,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 16, Math.PI), material);
  // The arc starts on +x and sweeps through +y; flip it to hang below unless it's an inverted bend, then turn
  // its plane from x–y to z–y.
  m.rotation.set(0, Math.PI / 2, up ? 0 : Math.PI);
  m.position.set(x, y, z);
  return m;
}
