import { describe, expect, it } from 'vitest';
import { TEST_SITE } from './helpers';
import { effectiveTransform, placeLevel } from '../src/inspection/placement';
import { resolveFixture } from '../src/inspection/props';
import { useTool } from '../src/inspection/tools';
import { M_PER_IN } from '../src/inspection/tools/units';
import { fixtureHitbox } from '../src/world/fixtures/specs';
import { elmStreet } from '../src/data/levels/elm-street';
import type { InspectableDef, LevelDef } from '../src/world/levelTypes';

const outlet = (rotY: number, props?: InspectableDef['props']): InspectableDef => ({
  id: 'o',
  name: 'o',
  fixture: 'outlet',
  transform: { pos: { x: 2, y: 0.3, z: 2 }, rotY },
  ...(props ? { props } : {}),
});

describe('effectiveTransform', () => {
  it('leaves unshifted items alone (same object)', () => {
    const d = outlet(0);
    expect(effectiveTransform(d, resolveFixture(d))).toBe(d.transform);
    const sink: InspectableDef = { id: 's', name: 's', fixture: 'sink', transform: { pos: { x: 1, y: 0, z: 1 } } };
    expect(effectiveTransform(sink, resolveFixture(sink))).toBe(sink.transform);
  });

  it("slides an outlet toward the viewer's right, for every rotation", () => {
    const d = 10 * M_PER_IN;
    // rotY 0 faces +z, so the viewer looks toward -z and their right is +x.
    const cases: [number, number, number][] = [
      [0, d, 0],
      [90, 0, -d],
      [180, -d, 0],
      [-90, 0, d],
    ];
    for (const [rotY, dx, dz] of cases) {
      const def = outlet(rotY, { shiftIn: 10 });
      const t = effectiveTransform(def, resolveFixture(def));
      expect(t.pos.x, `rotY ${rotY}`).toBeCloseTo(2 + dx, 9);
      expect(t.pos.z, `rotY ${rotY}`).toBeCloseTo(2 + dz, 9);
      expect(t.pos.y).toBe(0.3);
      expect(t.rotY).toBe(rotY);
    }
  });

  it('a negative shift goes left', () => {
    const def = outlet(0, { shiftIn: -10 });
    expect(effectiveTransform(def, resolveFixture(def)).pos.x).toBeCloseTo(2 - 10 * M_PER_IN, 9);
  });
});

describe('placeLevel', () => {
  const level: LevelDef = {
    id: 't',
    name: 'T',
    spawn: { pos: { x: 1, z: 1 }, yawDeg: 0 },
    wallHeight: 2.7,
    wallThickness: 0.15,
    wallColor: 0,
    rooms: [{ id: 'r', name: 'R', min: { x: 0, z: 0 }, max: { x: 8, z: 4 }, floorColor: 0 }],
    walls: [],
    ...TEST_SITE,
    inspectables: [outlet(0)],
  };

  it('applies overrides to states and positions without touching the input level', () => {
    const before = JSON.stringify(level);
    const placed = placeLevel(level, new Map([['o', { shiftIn: 12 }]]));
    expect(placed.states.get('o')).toMatchObject({ kind: 'outlet', props: { shiftIn: 12 } });
    expect(placed.level.inspectables[0]!.transform.pos.x).toBeCloseTo(2 + 12 * M_PER_IN, 9);
    expect(JSON.stringify(level)).toBe(before);
  });

  it('with no overrides, keeps every def as is', () => {
    const placed = placeLevel(elmStreet);
    placed.level.inspectables.forEach((d, i) => expect(d).toBe(elmStreet.inspectables[i]));
  });
});

describe('the Elm Street spacing defect', () => {
  const id = 'hall-outlet-east';
  const def = elmStreet.inspectables.find((d) => d.id === id)!;
  const cand = def.candidateDefects!.find((c) => c.violation === 'E-SPACING')!;
  const placed = placeLevel(elmStreet, new Map([[id, cand.apply]]));
  const moved = placed.level.inspectables.find((d) => d.id === id)!;
  const state = placed.states.get(id)!;

  it('moves the hitbox with the receptacle', () => {
    const a = fixtureHitbox(def);
    const b = fixtureHitbox(moved);
    expect(b.minX - a.minX).toBeCloseTo(-24 * M_PER_IN, 9);
    expect(b.minZ).toBeCloseTo(a.minZ, 9);
  });

  it('the tape measure reads the gap to the corner over 6 ft', () => {
    const r = useTool('tape', { def: moved, state, level: placed.level, open: false });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.reading.lines).toContain('Along the wall, left: 6 ft 8 in to the corner');
      expect(r.reading.lines).toContain('Along the wall, right: 9 ft 6 in to the next receptacle');
    }
  });
});
