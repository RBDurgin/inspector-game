// Pure geometry for open wall framing on a rough-in site (no three.js). A wall's solid boxes (from `wallBoxes`)
// still collide and block aim; this only decides what gets drawn in their place: plates, studs at 16" on center,
// headers and rough sills around openings, and sheathing on the outside face.
import type { Box } from './geometry';
import type { InspectableDef, LevelDef, WallDef } from './levelTypes';
import { wallBoxes, type WallDefaults } from './walls';
import { fixtureBox } from './fixtures/specs';
import { M_PER_IN } from '../inspection/tools/units';

const IN = M_PER_IN;
/** Dimensional lumber is 1-1/2" thick. */
export const LUMBER_T = 1.5 * IN;
/** Wall studs are drawn at this spacing, on center. */
export const WALL_STUD_OC_IN = 16;
/** Generic headers over openings are drawn as 2x10s. */
const HEADER_DEPTH = 9.25 * IN;
/** 7/16" OSB on the outside face of exterior walls. */
export const SHEATHING_T = (7 / 16) * IN;

const EPS = 1e-9;

type Axis = 'x' | 'z';

function axisOf(wall: WallDef): Axis {
  return wall.from.z === wall.to.z ? 'x' : 'z';
}

/** Stud centers across [lo, hi]: one at each end, and every 16" from the low end between them (never wider). */
export function studLine(lo: number, hi: number): number[] {
  const first = lo + LUMBER_T / 2;
  const last = hi - LUMBER_T / 2;
  if (last - first < LUMBER_T) return [(lo + hi) / 2];
  const xs: number[] = [];
  const oc = WALL_STUD_OC_IN * IN;
  for (let x = first; x < last - LUMBER_T; x += oc) xs.push(x);
  // A short last bay gets a filler stud so no gap runs over 16".
  if (last - xs.at(-1)! > oc + 1e-9) xs.push((xs.at(-1)! + last) / 2);
  xs.push(last);
  return xs;
}

/**
 * The framing members that fill one solid wall box. A box from the floor gets a bottom plate, one up to the wall
 * height gets a double top plate; one above an opening gets a header, one below a window a rough sill. Studs (or
 * cripples) fill what is left between them.
 */
export function frameBox(box: Box, axis: Axis, height: number): Box[] {
  const lo = axis === 'x' ? box.minX : box.minZ;
  const hi = axis === 'x' ? box.maxX : box.maxZ;
  const member = (a0: number, a1: number, b0: number, b1: number): Box =>
    axis === 'x'
      ? { minX: a0, maxX: a1, minY: b0, maxY: b1, minZ: box.minZ, maxZ: box.maxZ }
      : { minX: box.minX, maxX: box.maxX, minY: b0, maxY: b1, minZ: a0, maxZ: a1 };
  const fromFloor = box.minY <= EPS;
  const toTop = box.maxY >= height - EPS;
  const topPlate = toTop ? Math.min(2 * LUMBER_T, box.maxY - box.minY) : 0;
  const out: Box[] = [];
  let b0 = box.minY;
  let b1 = box.maxY;
  if (toTop) {
    out.push(member(lo, hi, b1 - topPlate, b1));
    b1 -= topPlate;
  } else {
    const sill = Math.min(LUMBER_T, b1 - b0);
    out.push(member(lo, hi, b1 - sill, b1));
    b1 -= sill;
  }
  if (fromFloor) {
    const plate = Math.min(LUMBER_T, b1 - b0);
    out.push(member(lo, hi, b0, b0 + plate));
    b0 += plate;
  } else {
    const header = Math.min(HEADER_DEPTH, b1 - b0);
    out.push(member(lo, hi, b0, b0 + header));
    b0 += header;
  }
  if (b1 - b0 > 1e-3) for (const c of studLine(lo, hi)) out.push(member(c - LUMBER_T / 2, c + LUMBER_T / 2, b0, b1));
  return out.filter((b) => b.maxY - b.minY > EPS);
}

const overlaps = (a: Box, b: Box): boolean =>
  a.minX < b.maxX - 1e-6 && a.maxX > b.minX + 1e-6 &&
  a.minY < b.maxY - 1e-6 && a.maxY > b.minY + 1e-6 &&
  a.minZ < b.maxZ - 1e-6 && a.maxZ > b.minZ + 1e-6;

/**
 * Which side of the wall faces outdoors: +1 or −1 along the axis perpendicular to the wall, or 0 for an interior
 * wall (rooms, or nothing, on both sides). Judged at the wall's midpoint.
 */
export function outsideSide(level: LevelDef, wall: WallDef): -1 | 0 | 1 {
  const axis = axisOf(wall);
  const mid = { x: (wall.from.x + wall.to.x) / 2, z: (wall.from.z + wall.to.z) / 2 };
  const off = (wall.thickness ?? level.wallThickness) / 2 + 0.1;
  const inside = (s: number): boolean => {
    const p = axis === 'x' ? { x: mid.x, z: mid.z + s * off } : { x: mid.x + s * off, z: mid.z };
    return level.rooms.some((r) => p.x > r.min.x && p.x < r.max.x && p.z > r.min.z && p.z < r.max.z);
  };
  const plus = inside(1);
  const minus = inside(-1);
  if (plus === minus) return 0;
  return plus ? -1 : 1;
}

/**
 * Boxes that hide the wall framing behind inspectable framing (stud bays and headers on a wall face draw their own
 * lumber): each such fixture's box, grown sideways by the wall thickness so it reaches into the wall behind it.
 */
export function framingCovers(defs: readonly InspectableDef[], wallThickness: number): Box[] {
  return defs
    .filter((d) => d.fixture === 'stud-bay' || d.fixture === 'header')
    .map((d) => {
      const b = fixtureBox(d);
      const g = wallThickness;
      return { ...b, minX: b.minX - g, maxX: b.maxX + g, minZ: b.minZ - g, maxZ: b.maxZ + g };
    });
}

export interface WallFrame {
  /** Lumber: plates, studs, headers, sills, cripples. */
  members: Box[];
  /** Sheathing panels on the outside face (empty for interior walls). */
  sheathing: Box[];
}

/** The open framing drawn for one wall, minus members hidden behind `covers`. */
export function frameWall(level: LevelDef, wall: WallDef, covers: readonly Box[] = []): WallFrame {
  const defaults: WallDefaults = { height: level.wallHeight, thickness: level.wallThickness };
  const height = wall.height ?? defaults.height;
  const axis = axisOf(wall);
  const boxes = wallBoxes(wall, defaults);
  const members = boxes
    .flatMap((b) => frameBox(b, axis, height))
    .filter((m) => !covers.some((c) => overlaps(m, c)));
  const side = outsideSide(level, wall);
  const sheathing: Box[] =
    side === 0
      ? []
      : boxes.map((b) => {
          if (axis === 'x') {
            return side > 0
              ? { ...b, minZ: b.maxZ, maxZ: b.maxZ + SHEATHING_T }
              : { ...b, minZ: b.minZ - SHEATHING_T, maxZ: b.minZ };
          }
          return side > 0
            ? { ...b, minX: b.maxX, maxX: b.maxX + SHEATHING_T }
            : { ...b, minX: b.minX - SHEATHING_T, maxX: b.minX };
        });
  return { members, sheathing };
}
