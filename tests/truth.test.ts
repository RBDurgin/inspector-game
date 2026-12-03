import { describe, expect, it } from 'vitest';
import { TEST_SITE } from './helpers';
import { violationsOf } from '../src/inspection/truth';
import type { PropOverrides } from '../src/inspection/props';
import { placeLevel } from '../src/inspection/placement';
import { elmStreet } from '../src/data/levels/elm-street';
import { getViolation, FIXTURE_TRADE } from '../src/data/codebook';
import type { InspectableDef, LevelDef } from '../src/world/levelTypes';
import { M_PER_FT } from '../src/inspection/tools/units';

const FACE = 0.075;
/** The item's truth with `o` applied, measured on the placed level (overrides can move fixtures). */
const truthOf = (level: LevelDef, def: InspectableDef, o: PropOverrides = {}) => {
  const withDef = level.inspectables.some((d) => d.id === def.id)
    ? level
    : { ...level, inspectables: [...level.inspectables, def] };
  const placed = placeLevel(withDef, new Map([[def.id, o]]));
  const moved = placed.level.inspectables.find((d) => d.id === def.id)!;
  return violationsOf(placed.level, moved, placed.states.get(def.id)!);
};

const outlet = (id: string, x: number, z: number, y = 0.3, rotY = 0): InspectableDef => ({
  id,
  name: id,
  fixture: 'outlet',
  transform: { pos: { x, y, z }, rotY },
});
const room = (inspectables: InspectableDef[]): LevelDef => ({
  id: 't',
  name: 'T',
  spawn: { pos: { x: 1, z: 1 }, yawDeg: 0 },
  wallHeight: 2.7,
  wallThickness: 0.15,
  wallColor: 0,
  rooms: [{ id: 'r', name: 'R', min: { x: 0, z: 0 }, max: { x: 8, z: 4 }, floorColor: 0 }],
  walls: [],
  ...TEST_SITE,
  inspectables,
});

describe('violationsOf', () => {
  it('Elm Street base props are compliant', () => {
    for (const d of elmStreet.inspectables) expect(truthOf(elmStreet, d), d.id).toEqual([]);
  });

  it('every Elm Street candidate defect causes exactly its violation, of the right trade', () => {
    for (const d of elmStreet.inspectables) {
      for (const c of d.candidateDefects ?? []) {
        expect(getViolation(c.violation)?.trade, c.violation).toBe(FIXTURE_TRADE[d.fixture]);
        expect(truthOf(elmStreet, d, c.apply), `${d.id} ${c.violation}`).toEqual([c.violation]);
      }
    }
  });

  it('GFCI is required only within 6 ft of a sink in the same room', () => {
    const sink: InspectableDef = { id: 's', name: 's', fixture: 'sink', transform: { pos: { x: 4, y: 0, z: FACE } } };
    // Sink footprint spans x 3.55..4.45. Spacing peers sit 1.5 m apart so only GFCI is in play.
    const near = outlet('near', 3.55 - 1.8, FACE, 1.05);
    const far = outlet('far', 3.55 - 1.9, FACE, 1.05);
    const lvl = room([sink, near, far]);
    expect(truthOf(lvl, near)).toEqual(['E-GFCI']);
    expect(truthOf(lvl, near, { gfci: true })).toEqual([]);
    expect(truthOf(lvl, far)).toEqual([]);
  });

  it('spacing: 6 ft to a corner, 12 ft between receptacles, wall receptacles only', () => {
    const inner = FACE;
    const a = outlet('a', inner + 6 * M_PER_FT, FACE);
    const b = outlet('b', inner + 6 * M_PER_FT + 0.5, FACE); // 8 m room: b is > 6 ft from the east corner
    expect(truthOf(room([a, b]), a)).toEqual([]);
    expect(truthOf(room([a, b]), b)).toEqual(['E-SPACING']);
    const lone = outlet('lone', 4, FACE);
    expect(truthOf(room([lone]), lone)).toEqual(['E-SPACING']);
    const counter = outlet('counter', 4, FACE, 1.05);
    expect(truthOf(room([counter]), counter)).toEqual([]);
  });

  it('reads the prop-based rules', () => {
    const lvl = room([]);
    const sink: InspectableDef = { id: 's', name: 's', fixture: 'sink', transform: { pos: { x: 4, y: 0, z: FACE } } };
    expect(truthOf(lvl, sink, { drainSlopeInPerFt: 0.25 })).toEqual([]);
    expect(truthOf(lvl, sink, { drainSlopeInPerFt: 0.1875 })).toEqual(['P-DRAIN-SLOPE']);
    expect(truthOf(lvl, sink, { dishwasher: 'air-gap' })).toEqual([]);
    expect(truthOf(lvl, sink, { trap: 's', cleanout: false })).toEqual(['P-S-TRAP', 'P-CLEANOUT']);
    const wh: InspectableDef = { id: 'w', name: 'w', fixture: 'water-heater', transform: { pos: { x: 4, y: 0, z: FACE } } };
    expect(truthOf(lvl, wh, { tprEndHeightIn: 6 })).toEqual([]);
    expect(truthOf(lvl, wh, { tprEndHeightIn: 6.5 })).toEqual(['P-TPR-DISCHARGE']);
    const sw: InspectableDef = { id: 'sw', name: 'sw', fixture: 'switch', transform: { pos: { x: 4, y: 1.2, z: FACE } } };
    expect(truthOf(lvl, sw, { coverPlate: false })).toEqual(['E-COVER-PLATE']);
    expect(truthOf(lvl, sw, { connected: false })).toEqual(['E-SWITCH']);
    const jb: InspectableDef = { id: 'jb', name: 'jb', fixture: 'junction-box', transform: { pos: { x: 4, y: 2.2, z: FACE } } };
    expect(truthOf(lvl, jb)).toEqual([]);
    expect(truthOf(lvl, jb, { cover: false })).toEqual(['E-JBOX-COVER']);
  });
});
