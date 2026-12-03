import { describe, expect, it } from 'vitest';
import type { Object3D } from 'three';
import { SwitchBoard, switchedRoom, switchPrompt } from '../src/inspection/switches';
import { resolveFixture, type PropOverrides } from '../src/inspection/props';
import { observe } from '../src/inspection/observe';
import { createFixture } from '../src/world/fixtures';
import { setToggle, TOGGLE_NODE } from '../src/world/fixtures/electrical';
import { elmStreet } from '../src/data/levels/elm-street';
import { mapleCourt } from '../src/data/levels/maple-court';
import type { InspectableDef } from '../src/world/levelTypes';

const def = (id: string): InspectableDef => {
  const d = [...elmStreet.inspectables, ...mapleCourt.inspectables].find((i) => i.id === id);
  if (!d) throw new Error(id);
  return d;
};
const sw = (o: PropOverrides = {}) =>
  resolveFixture({ id: 's', name: 'S', fixture: 'switch', transform: { pos: { x: 0, y: 0, z: 0 } } }, o);

describe('switchedRoom', () => {
  it("runs the light of the room each light switch faces into", () => {
    for (const [id, room] of [
      ['kitchen-switch', 'kitchen'],
      ['bath-switch', 'bathroom'],
      ['utility-switch', 'utility'],
      ['hall-switch', 'hall'],
    ] as const) {
      expect(switchedRoom(elmStreet, def(id), resolveFixture(def(id))), id).toBe(room);
    }
    expect(switchedRoom(mapleCourt, def('bedroom-switch'), resolveFixture(def('bedroom-switch')))).toBe('bedroom');
  });

  it('runs no light for the disposal switch or a non-switch', () => {
    const disposal = def('kitchen-disposal-switch');
    expect(switchedRoom(elmStreet, disposal, resolveFixture(disposal))).toBeNull();
    const outlet = def('kitchen-fridge-outlet');
    expect(switchedRoom(elmStreet, outlet, resolveFixture(outlet))).toBeNull();
  });

  it('gives every room at most one light switch', () => {
    for (const level of [elmStreet, mapleCourt]) {
      const rooms = level.inspectables
        .map((d) => switchedRoom(level, d, resolveFixture(d)))
        .filter((r) => r !== null);
      expect(new Set(rooms).size).toBe(rooms.length);
    }
  });
});

describe('SwitchBoard', () => {
  const board = () =>
    new SwitchBoard([
      { id: 'good', room: 'a', connected: true },
      { id: 'dead', room: 'b', connected: false },
      { id: 'disposal', room: null, connected: true },
    ]);

  it('starts with every toggle up and every light on', () => {
    const b = board();
    for (const id of ['good', 'dead', 'disposal']) expect(b.isUp(id)).toBe(true);
    expect(b.isLit('a')).toBe(true);
    expect(b.isLit('b')).toBe(true);
  });

  it('turns a connected light off and back on', () => {
    const b = board();
    expect(b.flip('good')).toEqual({ up: false, lightOn: false, worked: true });
    expect(b.isLit('a')).toBe(false);
    expect(b.flip('good')).toEqual({ up: true, lightOn: true, worked: true });
    expect(b.isLit('a')).toBe(true);
  });

  it("flips a disconnected switch without touching its light", () => {
    const b = board();
    expect(b.flip('dead')).toEqual({ up: false, lightOn: true, worked: false });
    expect(b.flip('dead')).toEqual({ up: true, lightOn: true, worked: false });
    expect(b.isLit('b')).toBe(true);
  });

  it('runs a switch with no light, and remembers what was tried', () => {
    const b = board();
    expect(b.wasFlipped('disposal')).toBe(false);
    expect(b.flip('disposal')).toEqual({ up: false, lightOn: null, worked: true });
    expect(b.wasFlipped('disposal')).toBe(true);
    expect(b.wasFlipped('good')).toBe(false);
    expect(b.has('good')).toBe(true);
    expect(b.has('nope')).toBe(false);
    expect(() => b.flip('nope')).toThrow();
  });
});

describe('switch prompts, observations, and mesh', () => {
  it('prompts F to flip a switch only', () => {
    expect(switchPrompt(sw())).toEqual({ key: 'F', verb: 'Flip switch' });
    const outlet = def('kitchen-fridge-outlet');
    expect(switchPrompt(resolveFixture(outlet))).toBeNull();
  });

  it('says what a flip did only once it has been tried', () => {
    expect(observe(sw()).at(-1)).toMatch(/^Not tried yet/);
    expect(observe(sw({ connected: false })).at(-1)).toMatch(/^Not tried yet/);
    expect(observe(sw(), false, true).at(-1)).toBe('Flipped it: the ceiling light follows the switch');
    expect(observe(sw({ connected: false }), false, true).at(-1)).toBe("Flipped it: the ceiling light doesn't respond");
    expect(observe(sw({ load: 'disposal' }), false, true).at(-1)).toBe('Flipped it: the disposal grinds');
  });

  it('builds the lever up and flips it down', () => {
    const obj = createFixture(sw()).object;
    const lever = obj.getObjectByName(TOGGLE_NODE) as Object3D;
    const up = lever.rotation.x;
    expect(up).toBeLessThan(0);
    setToggle(obj, false);
    expect(lever.rotation.x).toBe(-up);
    setToggle(obj, true);
    expect(lever.rotation.x).toBe(up);
  });
});
