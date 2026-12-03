import { describe, expect, it } from 'vitest';
import { TEST_SITE } from './helpers';
import { TOOLS, useTool } from '../src/inspection/tools';
import { TOOL_IDS, type ToolId, type ToolResult } from '../src/inspection/tools/types';
import { formatInches, formatLength, M_PER_FT, M_PER_IN } from '../src/inspection/tools/units';
import { facing, nearestSinkDistance, neighborGaps, viewerRight } from '../src/inspection/tools/layout';
import { resolveFixture, type PropOverrides } from '../src/inspection/props';
import { ReadingLog } from '../src/inspection/readingLog';
import { elmStreet } from '../src/data/levels/elm-street';
import type { InspectableDef, LevelDef } from '../src/world/levelTypes';

const FACE = 0.075;

// One 6 m × 4 m room; three receptacles on the north wall (facing +z), one on the west wall, and a sink.
const outlet = (id: string, x: number, z: number, rotY = 0): InspectableDef => ({
  id,
  name: id,
  fixture: 'outlet',
  transform: { pos: { x, y: 0.3, z }, rotY },
});
const room: LevelDef = {
  id: 't',
  name: 'Test',
  spawn: { pos: { x: 3, z: 2 }, yawDeg: 0 },
  wallHeight: 2.7,
  wallThickness: 0.15,
  wallColor: 0,
  rooms: [{ id: 'r', name: 'R', min: { x: 0, z: 0 }, max: { x: 6, z: 4 }, floorColor: 0 }],
  walls: [],
  ...TEST_SITE,
  inspectables: [
    outlet('n1', 1, FACE),
    outlet('n2', 2.5, FACE),
    outlet('n3', 5, FACE),
    outlet('w1', FACE, 2, 90),
    { id: 'sink', name: 'Sink', fixture: 'sink', transform: { pos: { x: 3.5, y: 0, z: FACE } } },
    { id: 'toilet', name: 'Toilet', fixture: 'toilet', transform: { pos: { x: 5.5, y: 0, z: 4 - FACE }, rotY: 180 } },
  ],
};
const item = (id: string, level: LevelDef = room): InspectableDef => {
  const d = level.inspectables.find((i) => i.id === id);
  if (!d) throw new Error(id);
  return d;
};

function use(tool: ToolId, def: InspectableDef, overrides: PropOverrides = {}, level: LevelDef = room): ToolResult {
  return useTool(tool, { def, state: resolveFixture(def, overrides), level, open: true });
}
function lines(tool: ToolId, def: InspectableDef, overrides: PropOverrides = {}, level?: LevelDef): string[] {
  const r = use(tool, def, overrides, level);
  if (!r.ok) throw new Error(`expected a reading, got: ${r.message}`);
  expect(r.reading.tool).toBe(tool);
  return r.reading.lines;
}

describe('units', () => {
  it('formats lengths in feet and inches', () => {
    expect(formatLength(7 * M_PER_IN)).toBe('7 in');
    expect(formatLength(12 * M_PER_FT)).toBe('12 ft 0 in');
    expect(formatLength(40 * M_PER_IN)).toBe('3 ft 4 in');
    expect(formatLength(11.6 * M_PER_IN)).toBe('1 ft 0 in');
  });

  it('formats inches as reduced sixteenths', () => {
    expect(formatInches(0.25)).toBe('1/4"');
    expect(formatInches(0.125)).toBe('1/8"');
    expect(formatInches(-0.1875)).toBe('3/16"');
    expect(formatInches(1.5)).toBe('1 1/2"');
    expect(formatInches(0.01)).toBe('0"');
  });
});

describe('layout', () => {
  it('maps rotations to facing and viewer-right directions', () => {
    expect(facing(0)).toEqual({ x: 0, z: 1 });
    expect(facing(90)).toEqual({ x: 1, z: 0 });
    expect(facing(-90)).toEqual({ x: -1, z: 0 });
    // Facing a north-wall fixture (looking -z), +x is on the right.
    expect(viewerRight(0)).toEqual({ x: 1, z: -0 });
    expect(viewerRight(90)).toEqual({ x: 0, z: -1 });
  });

  it('measures gaps to neighboring receptacles and corners along the wall', () => {
    const gaps = (id: string) => {
      const g = neighborGaps(room, item(id));
      if (!g) throw new Error('no room');
      return { left: [g.left.to, +g.left.distance.toFixed(3)], right: [g.right.to, +g.right.distance.toFixed(3)] };
    };
    expect(gaps('n1')).toEqual({ left: ['corner', 0.925], right: ['receptacle', 1.5] });
    expect(gaps('n2')).toEqual({ left: ['receptacle', 1.5], right: ['receptacle', 2.5] });
    expect(gaps('n3')).toEqual({ left: ['receptacle', 2.5], right: ['corner', 0.925] });
    // West wall, facing +x: the viewer looks -x, so the right side is toward z = 0.
    expect(gaps('w1')).toEqual({ left: ['corner', 1.925], right: ['corner', 1.925] });
  });

  it('measures horizontal distance to the nearest sink in the room', () => {
    expect(nearestSinkDistance(room, item('n2'))).toBeCloseTo(0.55);
    expect(nearestSinkDistance(room, item('n3'))).toBeCloseTo(1.05);
    const noSink = { ...room, inspectables: room.inspectables.filter((i) => i.fixture !== 'sink') };
    expect(nearestSinkDistance(noSink, item('n1'))).toBeNull();
  });
});

describe('tape measure', () => {
  it('reads receptacle height, sink distance, and spacing', () => {
    expect(lines('tape', item('n2'))).toEqual([
      'Height to bottom of plate: 1 ft 0 in',
      'Nearest sink: 1 ft 10 in',
      'Along the wall, left: 4 ft 11 in to the next receptacle',
      'Along the wall, right: 8 ft 2 in to the next receptacle',
    ]);
  });

  it('reads the TPR discharge height', () => {
    const wh: InspectableDef = { id: 'wh', name: 'WH', fixture: 'water-heater', transform: { pos: { x: 1, y: 0, z: FACE } } };
    expect(lines('tape', wh)).toEqual(['TPR discharge pipe ends 4 in above the floor']);
    expect(lines('tape', wh, { tprEndHeightIn: 30 })).toEqual(['TPR discharge pipe ends 2 ft 6 in above the floor']);
  });

  it('reads toilet centerline to side wall', () => {
    expect(lines('tape', item('toilet'))).toEqual(['Centerline to nearest side wall: 1 ft 5 in']);
  });
});

describe('outlet tester', () => {
  const o = item('n1');
  it('shows wiring faults', () => {
    expect(lines('tester', o)[0]).toBe('Tester lights: CORRECT');
    expect(lines('tester', o, { wiring: 'reversed' })[0]).toBe('Tester lights: HOT/NEU REVERSE');
    expect(lines('tester', o, { wiring: 'open-ground' })[0]).toBe('Tester lights: OPEN GROUND');
  });

  it('tests GFCI protection', () => {
    expect(lines('tester', o, { gfci: true })[1]).toMatch(/trips/);
    expect(lines('tester', o, { gfci: false })[1]).toMatch(/nothing trips/);
    expect(lines('tester', o, { gfci: true, wiring: 'open-ground' })[1]).toMatch(/needs a ground/);
  });

  it('only fits receptacles', () => {
    expect(use('tester', item('sink')).ok).toBe(false);
    expect(use('tester', item('toilet')).ok).toBe(false);
  });
});

describe('level', () => {
  const sink = item('sink');
  it('reads drain slope to the nearest 1/16" per foot', () => {
    expect(lines('level', sink)).toEqual(['Trap arm falls 1/4" per ft toward the wall drain']);
    expect(lines('level', sink, { drainSlopeInPerFt: 0.125 })).toEqual(['Trap arm falls 1/8" per ft toward the wall drain']);
    expect(lines('level', sink, { drainSlopeInPerFt: -0.1875 })).toEqual(['Trap arm rises 3/16" per ft toward the wall drain']);
    expect(lines('level', sink, { drainSlopeInPerFt: 0.02 })).toEqual(['Trap arm: dead level (0" per ft)']);
  });

  it('has nothing to read on wall plates', () => {
    expect(use('level', item('n1')).ok).toBe(false);
  });
});

describe('flashlight', () => {
  it('cannot see behind a closed cabinet, panel door, or burner cover', () => {
    const closed = (def: InspectableDef) =>
      useTool('flashlight', { def, state: resolveFixture(def), level: room, open: false });
    const r = closed(item('sink'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe('Open the cabinet first (F).');
    const at = (fixture: 'panel' | 'water-heater'): InspectableDef => ({
      id: fixture,
      name: fixture,
      fixture,
      transform: { pos: { x: 1, y: 0, z: FACE } },
    });
    expect(closed(at('panel')).ok).toBe(false);
    expect(closed(at('water-heater')).ok).toBe(false);
    // Fixtures without a door don't care.
    expect(closed(item('toilet')).ok).toBe(true);
  });

  it('reveals what is under the sink', () => {
    expect(lines('flashlight', item('sink'))).toEqual([
      'Trap: P-trap with a horizontal arm into the wall',
      'Vent: the trap arm ties into a vented wall stub',
    ]);
    const bad = lines('flashlight', item('sink'), { trap: 's', vent: 'aav-inaccessible', dishwasher: 'no-loop' });
    expect(bad[0]).toMatch(/S-shaped/);
    expect(bad[1]).toMatch(/air admittance valve/);
    expect(bad[2]).toMatch(/straight into the disposal/);
  });

  it('reveals the panel interior', () => {
    const panel: InspectableDef = { id: 'p', name: 'P', fixture: 'panel', transform: { pos: { x: 1, y: 1.2, z: FACE } } };
    expect(lines('flashlight', panel)[0]).toMatch(/single conductor/);
    expect(lines('flashlight', panel, { doubleTap: true })[0]).toMatch(/two conductors/);
    expect(lines('flashlight', panel, { undersizedWire: true })[1]).toMatch(/14 AWG/);
  });
});

describe('junction box', () => {
  const jbox: InspectableDef = { id: 'j', name: 'J', fixture: 'junction-box', transform: { pos: { x: 1, y: 2.2, z: FACE } } };
  it('tape reads its height, the flashlight sees splices only with the cover off', () => {
    expect(lines('tape', jbox)[0]).toMatch(/7 ft 3 in/);
    expect(use('flashlight', jbox).ok).toBe(false);
    expect(lines('flashlight', jbox, { cover: false })[0]).toMatch(/splices/);
    expect(use('tester', jbox).ok).toBe(false);
    expect(use('level', jbox).ok).toBe(false);
  });
});

describe('codebook coverage', () => {
  it('every tool has a unique key 1–5', () => {
    expect(TOOL_IDS.map((t) => TOOLS[t].key)).toEqual(['1', '2', '3', '4', '5']);
  });

  it('Elm Street candidate defects show up on the right tools', () => {
    const e = (id: string) => item(id, elmStreet);
    const defect = (id: string, i = 0) => e(id).candidateDefects![i]!.apply;
    expect(lines('tester', e('bath-outlet'), defect('bath-outlet'), elmStreet)[0]).toMatch(/REVERSE/);
    expect(lines('level', e('kitchen-sink'), defect('kitchen-sink'), elmStreet)[0]).toMatch(/rises/);
    expect(lines('flashlight', e('utility-panel'), defect('utility-panel'), elmStreet)[0]).toMatch(/two conductors/);
    expect(lines('tape', e('utility-water-heater'), defect('utility-water-heater'), elmStreet)[0]).toMatch(/1 ft 6 in/);
    expect(lines('tape', e('kitchen-counter-outlet'), {}, elmStreet)[1]).toMatch(/Nearest sink/);
  });
});

describe('ReadingLog', () => {
  it('keeps one reading per tool, in tool order', () => {
    const log = new ReadingLog();
    log.record('a', { tool: 'level', lines: ['x'] });
    log.record('a', { tool: 'tape', lines: ['y'] });
    log.record('a', { tool: 'level', lines: ['z'] });
    expect(log.get('a')).toEqual([
      { tool: 'tape', lines: ['y'] },
      { tool: 'level', lines: ['z'] },
    ]);
    expect(log.has('a', 'tester')).toBe(false);
    expect(log.get('b')).toEqual([]);
  });
});
