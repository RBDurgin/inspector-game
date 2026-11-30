// Pure: where each item really sits once its state is known. Some props move a fixture (an outlet's `shiftIn`
// slides it along its wall), so the mesh, the hitbox, the tape measure, and the truth all read positions from a
// *placed* level built here, never from the raw level data.
import type { InspectableDef, LevelDef } from '../world/levelTypes';
import { resolveFixture, type FixtureState, type PropOverrides } from './props';
import { viewerRight } from './tools/layout';
import { M_PER_IN } from './tools/units';

export type Transform = InspectableDef['transform'];

/** The item's transform after props that move it are applied. */
export function effectiveTransform(def: InspectableDef, state: FixtureState): Transform {
  if (state.kind === 'outlet' && state.props.shiftIn !== 0) {
    const r = viewerRight(def.transform.rotY);
    const d = state.props.shiftIn * M_PER_IN;
    const { x, y, z } = def.transform.pos;
    return { ...def.transform, pos: { x: x + r.x * d, y, z: z + r.z * d } };
  }
  return def.transform;
}

export interface PlacedLevel {
  /** The level with every inspectable at its effective transform. Don't place it again (shifts would stack). */
  level: LevelDef;
  /** Each item's resolved state, by id. */
  states: ReadonlyMap<string, FixtureState>;
}

/** Resolves every item (base props, then `overrides`) and moves it to where its state puts it. */
export function placeLevel(level: LevelDef, overrides: ReadonlyMap<string, PropOverrides> = new Map()): PlacedLevel {
  const states = new Map<string, FixtureState>();
  const inspectables = level.inspectables.map((def) => {
    const state = resolveFixture(def, overrides.get(def.id));
    states.set(def.id, state);
    const transform = effectiveTransform(def, state);
    return transform === def.transform ? def : { ...def, transform };
  });
  return { level: { ...level, inspectables }, states };
}
