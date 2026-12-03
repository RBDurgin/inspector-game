import type { Vec2, Vec3 } from './geometry';
import type { Trade } from '../data/codebook';
import type { Difficulty, PresetTuning } from '../scoring/seed';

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
  /** On an open-framed site, draw this wall as a solid box anyway (a concrete stem wall). */
  solid?: boolean;
}

export interface RoomDef {
  id: string;
  name: string;
  min: Vec2;
  max: Vec2;
  floorColor: number;
  /**
   * Defaults to the level's wall height. A lower ceiling is solid: the space above it blocks movement, so the
   * player must crouch to get in (a crawlspace).
   */
  ceilingHeight?: number;
}

export interface LevelDef {
  id: string;
  name: string;
  /** One line for the title screen's site card. */
  blurb: string;
  /** The trades this site's work order covers (tests check it matches the fixtures). */
  trades: readonly Trade[];
  spawn: { pos: Vec2; yawDeg: number };
  wallHeight: number;
  wallThickness: number;
  wallColor: number;
  /**
   * Rough-in stage: walls are drawn as open framing (studs and plates, sheathed on the outside) that you can see
   * through. Their colliders and aim occluders stay solid boxes.
   */
  openWalls?: boolean;
  rooms: RoomDef[];
  walls: WallDef[];
  inspectables: InspectableDef[];
  /** The work order shown on the briefing screen before the inspection starts. */
  briefing: BriefingDef;
  /** Where the site's contractor stands (who they are lives in `data/contractors.ts`). */
  contractor: NpcPlacement;
  /**
   * Per-site adjustments to the difficulty presets (`presetFor` merges them), for a site whose candidate mix
   * leans one way: Maple Court's framing is mostly tape and meter work, so it damps the tool weight.
   */
  tuning?: Partial<Record<Difficulty, PresetTuning>>;
}

/** A standing figure: `pos` is the center of its footprint on the floor; `rotY` (degrees) turns it about +Y. */
export interface NpcPlacement {
  pos: Vec2;
  rotY: number;
}

/** Flavor for the briefing screen. Item counts and room lists are derived from the level, not written here. */
export interface BriefingDef {
  permit: string;
  /** Who did the work. */
  contractor: string;
  /** One or two sentences on what the permit covers. */
  scope: string;
  /** The contractor's note to the inspector. */
  contractorNote: string;
}

export type FixtureKind =
  | 'outlet'
  | 'switch'
  | 'junction-box'
  | 'panel'
  | 'sink'
  | 'toilet'
  | 'water-heater'
  | 'stud-bay'
  | 'header'
  | 'joist';

/**
 * Something the player can inspect. `pos` is the back-center of the fixture's footprint at its base: the back
 * sits against the wall and the front faces local +z. `rotY` turns the fixture about +Y in degrees, in
 * multiples of 90 (0 faces +z, 90 faces +x, 180 faces -z, -90 faces -x).
 */
export interface InspectableDef {
  id: string;
  name: string;
  fixture: FixtureKind;
  transform: { pos: Vec3; rotY?: number };
  /** Fixture state that defects override and tools read. Base props should be code-compliant. */
  props?: Record<string, number | string | boolean>;
  /** Defects the seed may activate on this item (at most one per item per run). */
  candidateDefects?: CandidateDefect[];
}

/** A possible defect: the codebook violation it causes and the prop overrides that cause it. */
export interface CandidateDefect {
  violation: string;
  apply: Record<string, number | string | boolean>;
}
