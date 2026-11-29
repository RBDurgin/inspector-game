// Plain-data geometry types shared by pure game logic (no three.js dependency).
// World units are meters. +Y is up; the floor is at y = 0.

export interface Vec2 {
  x: number;
  z: number;
}

/** Axis-aligned bounding box. */
export interface Box {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
