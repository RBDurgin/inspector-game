// Pure fixture dimensions and placement math (no three.js). The mesh factories build to these sizes, so the
// hitboxes and colliders computed here line up with what the player sees.
import type { Box } from '../geometry';
import type { FixtureKind, InspectableDef } from '../levelTypes';
import { resolveFixture, type FixtureState } from '../../inspection/props';
import { M_PER_IN } from '../../inspection/tools/units';

export interface FixtureSize {
  w: number;
  h: number;
  d: number;
}

export interface FixtureSpec {
  /**
   * Width (local x), height (y), and depth out from the wall (local +z), in meters. Framing kinds size themselves
   * from their props (see `stateSize`); for them this is only the fallback for the fixed dimensions.
   */
  size: FixtureSize;
  /** Floor-standing fixtures block movement; small wall-mounted ones don't. */
  solid: boolean;
  /** Extra margin around the hitbox so small fixtures are easy to aim at. */
  hitPad: number;
}

export const FIXTURE_SPECS: Record<FixtureKind, FixtureSpec> = {
  outlet: { size: { w: 0.07, h: 0.115, d: 0.02 }, solid: false, hitPad: 0.05 },
  switch: { size: { w: 0.07, h: 0.115, d: 0.02 }, solid: false, hitPad: 0.05 },
  'junction-box': { size: { w: 0.1, h: 0.1, d: 0.055 }, solid: false, hitPad: 0.06 },
  panel: { size: { w: 0.4, h: 0.75, d: 0.12 }, solid: false, hitPad: 0.03 },
  sink: { size: { w: 0.9, h: 0.9, d: 0.6 }, solid: true, hitPad: 0.02 },
  toilet: { size: { w: 0.4, h: 0.8, d: 0.7 }, solid: true, hitPad: 0.02 },
  'water-heater': { size: { w: 0.56, h: 1.5, d: 0.56 }, solid: true, hitPad: 0.02 },
  // A 4 ft run of studs, 8 ft tall, as deep as its studs.
  'stud-bay': { size: { w: 48 * M_PER_IN, h: 96 * M_PER_IN, d: 3.5 * M_PER_IN }, solid: false, hitPad: 0.02 },
  // Header plus the cripples above it; the box is as tall as a 2x12 header so a seeded shallow one keeps its hitbox.
  header: { size: { w: 39 * M_PER_IN, h: 12 * M_PER_IN, d: 3.5 * M_PER_IN }, solid: false, hitPad: 0.03 },
  joist: { size: { w: 144 * M_PER_IN, h: 9.25 * M_PER_IN, d: 1.5 * M_PER_IN }, solid: false, hitPad: 0.04 },
};

/** Jack stud thickness on each side of a header. */
export const JACK_IN = 1.5;

/**
 * A fixture's size from its state. Framing members are sized by their size props (`SIZE_PROPS`), which defects
 * never override, so sizing from the base props (hitboxes) and from the seeded state (meshes) agree.
 */
export function stateSize(state: FixtureState): FixtureSize {
  const base = FIXTURE_SPECS[state.kind].size;
  switch (state.kind) {
    case 'stud-bay':
      return { ...base, d: state.props.studDepthIn * M_PER_IN };
    case 'header':
      return { ...base, w: (state.props.spanIn + 2 * JACK_IN) * M_PER_IN };
    case 'joist':
      return { ...base, w: state.props.spanIn * M_PER_IN, h: state.props.depthIn * M_PER_IN };
    default:
      return base;
  }
}

const SIZED_BY_PROPS: ReadonlySet<FixtureKind> = new Set(['stud-bay', 'header', 'joist']);

/** A fixture's size from its level data (base props). */
export function fixtureSize(def: InspectableDef): FixtureSize {
  return SIZED_BY_PROPS.has(def.fixture) ? stateSize(resolveFixture(def)) : FIXTURE_SPECS[def.fixture].size;
}

/** Normalizes a rotation to one of 0, 90, 180, 270 degrees; throws on anything else. */
export function quarterTurn(rotYDeg: number): 0 | 90 | 180 | 270 {
  const r = ((rotYDeg % 360) + 360) % 360;
  if (r === 0 || r === 90 || r === 180 || r === 270) return r;
  throw new Error(`fixture rotation must be a multiple of 90 degrees, got ${rotYDeg}`);
}

/**
 * The fixture's world-space AABB, grown by `pad` on every side. Local frame: x ∈ [-w/2, w/2], y ∈ [0, h],
 * z ∈ [0, d], rotated about +Y the same way three.js applies `rotation.y`.
 */
export function fixtureBox(def: InspectableDef, pad = 0): Box {
  const { w, h, d } = fixtureSize(def);
  const { pos, rotY = 0 } = def.transform;
  const hw = w / 2 + pad;
  const z0 = -pad;
  const z1 = d + pad;
  // three.js rotation.y by θ maps local (x, z) to (x cosθ + z sinθ, −x sinθ + z cosθ).
  let x: [number, number];
  let z: [number, number];
  switch (quarterTurn(rotY)) {
    case 0:
      x = [-hw, hw];
      z = [z0, z1];
      break;
    case 90:
      x = [z0, z1];
      z = [-hw, hw];
      break;
    case 180:
      x = [-hw, hw];
      z = [-z1, -z0];
      break;
    case 270:
      x = [-z1, -z0];
      z = [-hw, hw];
      break;
  }
  return {
    minX: pos.x + x[0],
    maxX: pos.x + x[1],
    minY: pos.y - pad,
    maxY: pos.y + h + pad,
    minZ: pos.z + z[0],
    maxZ: pos.z + z[1],
  };
}

/** The padded box the interaction raycast aims at. */
export function fixtureHitbox(def: InspectableDef): Box {
  return fixtureBox(def, FIXTURE_SPECS[def.fixture].hitPad);
}

/** Movement colliders for the level's solid fixtures. */
export function fixtureColliders(defs: readonly InspectableDef[]): Box[] {
  return defs.filter((d) => FIXTURE_SPECS[d.fixture].solid).map((d) => fixtureBox(d));
}
