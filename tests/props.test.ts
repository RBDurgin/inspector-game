import { describe, expect, it } from 'vitest';
import { PROP_DEFAULTS, resolveFixture } from '../src/inspection/props';
import { observe } from '../src/inspection/observe';
import { elmStreet } from '../src/data/levels/elm-street';
import type { InspectableDef } from '../src/world/levelTypes';

const def = (fixture: InspectableDef['fixture'], props?: InspectableDef['props']): InspectableDef => ({
  id: 'x',
  name: 'X',
  fixture,
  transform: { pos: { x: 0, y: 0, z: 0 } },
  ...(props ? { props } : {}),
});

describe('resolveFixture', () => {
  it('fills in compliant defaults', () => {
    expect(resolveFixture(def('outlet'))).toEqual({ kind: 'outlet', props: PROP_DEFAULTS.outlet });
    expect(resolveFixture(def('toilet'))).toEqual({ kind: 'toilet', props: {} });
  });

  it('applies level props, then overrides on top', () => {
    const s = resolveFixture(def('sink', { trap: 's', cleanout: false }), { trap: 'p', vent: 'none' });
    expect(s.kind).toBe('sink');
    expect(s.props).toMatchObject({ trap: 'p', cleanout: false, vent: 'none', supplies: 'ok' });
  });

  it('rejects unknown props, wrong types, bad enum values, and non-finite numbers', () => {
    expect(() => resolveFixture(def('outlet', { voltage: 120 }))).toThrow(/unknown prop/);
    expect(() => resolveFixture(def('outlet', { gfci: 'yes' }))).toThrow(/boolean/);
    expect(() => resolveFixture(def('outlet', { wiring: 'spicy' }))).toThrow(/one of/);
    expect(() => resolveFixture(def('sink', { drainSlopeInPerFt: Number.NaN }))).toThrow(/finite/);
    expect(() => resolveFixture(def('switch'), { gfci: true })).toThrow(/unknown prop/);
  });

  it('resolves every Elm Street item', () => {
    for (const d of elmStreet.inspectables) expect(() => resolveFixture(d)).not.toThrow();
  });
});

describe('observe', () => {
  it('reports the visual defects', () => {
    expect(observe(resolveFixture(def('outlet', { coverPlate: false })))[0]).toMatch(/No cover plate/);
    expect(observe(resolveFixture(def('switch')))[0]).toMatch(/installed/);
    expect(observe(resolveFixture(def('panel', { labeled: false })))[0]).toMatch(/blank/);
    expect(observe(resolveFixture(def('sink', { supplies: 'reversed', cleanout: false })))).toEqual([
      'Faucet: runs cold on the left, hot on the right',
      'No cleanout on the drain',
    ]);
    expect(observe(resolveFixture(def('water-heater', { tprEndThreaded: true })))).toEqual(['TPR pipe end: threaded']);
    expect(observe(resolveFixture(def('junction-box', { cover: false })))[0]).toMatch(/No cover/);
    expect(observe(resolveFixture(def('toilet')))).toEqual([]);
  });
});
