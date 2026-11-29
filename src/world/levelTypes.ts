import type { Vec2 } from './geometry';

/** A door or window cut into a wall. */
export interface OpeningDef {
  /** Distance from the wall's `from` point to the opening's center, in meters. */
  offset: number;
  width: number;
  height: number;
  /** Height of the bottom of the opening above the floor. 0 (default) is a doorway; > 0 is a window. */
  sill?: number;
}

/** A straight, axis-aligned wall running from `from` to `to` (they must share x or z). */
export interface WallDef {
  from: Vec2;
  to: Vec2;
  height?: number;
  thickness?: number;
  openings?: OpeningDef[];
  color?: number;
}

export interface RoomDef {
  id: string;
  name: string;
  min: Vec2;
  max: Vec2;
  floorColor: number;
  ceilingHeight?: number;
}

export interface LevelDef {
  id: string;
  name: string;
  spawn: { pos: Vec2; yawDeg: number };
  wallHeight: number;
  wallThickness: number;
  wallColor: number;
  rooms: RoomDef[];
  walls: WallDef[];
}
