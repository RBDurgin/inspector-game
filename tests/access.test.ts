import { describe, expect, it } from 'vitest';
import type { Object3D } from 'three';
import { ACCESS, AccessLog, accessPrompt, closedMessage, hasAccess } from '../src/inspection/access';
import { createFixture } from '../src/world/fixtures';
import { resolveFixture, type PropOverrides } from '../src/inspection/props';
import { observe } from '../src/inspection/observe';
import type { FixtureKind } from '../src/world/levelTypes';
import { FIXTURE_SPECS } from '../src/world/fixtures/specs';

const KINDS = Object.keys(FIXTURE_SPECS) as FixtureKind[];

const state = (fixture: FixtureKind, o: PropOverrides = {}) =>
  resolveFixture({ id: 't', name: 'T', fixture, transform: { pos: { x: 0, y: 0, z: 0 } } }, o);

/** Names of every node in a fixture's mesh. */
function names(fixture: FixtureKind, o: PropOverrides = {}): Set<string> {
  const out = new Set<string>();
  createFixture(state(fixture, o)).object.traverse((n: Object3D) => {
    if (n.name) out.add(n.name);
  });
  return out;
}

describe('access', () => {
  it('covers the sink, the panel, and the water heater', () => {
    expect(KINDS.filter(hasAccess).sort()).toEqual(['panel', 'sink', 'water-heater']);
  });

  it('prompts to open when closed and to close when open', () => {
    expect(accessPrompt('sink', false)).toEqual({ key: 'F', verb: 'Open cabinet' });
    expect(accessPrompt('sink', true)).toEqual({ key: 'F', verb: 'Close cabinet' });
    expect(accessPrompt('water-heater', false)?.verb).toBe('Remove burner cover');
    expect(accessPrompt('water-heater', true)?.verb).toBe('Replace burner cover');
    expect(accessPrompt('outlet', false)).toBeNull();
    expect(closedMessage('panel')).toBe('Open the panel door first (F).');
  });

  it('logs which items are open', () => {
    const log = new AccessLog();
    expect(log.isOpen('a')).toBe(false);
    expect(log.toggle('a')).toBe(true);
    expect(log.isOpen('a')).toBe(true);
    expect(log.isOpen('b')).toBe(false);
    expect(log.toggle('a')).toBe(false);
    expect(log.isOpen('a')).toBe(false);
    log.toggle('b');
    log.clear();
    expect(log.isOpen('b')).toBe(false);
  });

  it('notes an open door or cover in what the inspector sees, and nothing on fixtures without one', () => {
    expect(observe(state('sink'), true).at(-1)).toBe('Cabinet open: light it up to look inside');
    expect(observe(state('water-heater'), true).at(-1)).toMatch(/^Burner cover off/);
    expect(observe(state('sink'), false)).toEqual(observe(state('sink')));
    expect(observe(state('outlet'), true)).toEqual(observe(state('outlet')));
  });
});

describe('fixture rigs', () => {
  it('only fixtures with access have moving parts', () => {
    for (const kind of KINDS) {
      const { access } = createFixture(state(kind));
      expect(access !== null, kind).toBe(ACCESS[kind] !== undefined);
      if (access) expect(access.movers.length, kind).toBeGreaterThan(0);
    }
  });

  it('builds the sink interior to its state', () => {
    const ok = names('sink');
    for (const n of ['trap:p', 'vent:ok', 'cleanout', 'dw:none', 'supplies:ok', 'door:left', 'door:right']) {
      expect(ok.has(n), n).toBe(true);
    }
    expect(names('sink', { trap: 's' }).has('trap:s')).toBe(true);
    expect(names('sink', { vent: 'aav-inaccessible' }).has('vent:aav')).toBe(true);
    expect(names('sink', { vent: 'none' }).has('vent:none')).toBe(true);
    expect(names('sink', { cleanout: false }).has('cleanout')).toBe(false);
    for (const dw of ['high-loop', 'air-gap', 'no-loop'] as const) {
      expect(names('sink', { dishwasher: dw }).has(`dw:${dw}`), dw).toBe(true);
    }
    expect(names('sink', { supplies: 'reversed' }).has('supplies:reversed')).toBe(true);
  });

  it('builds the panel interior to its state', () => {
    const ok = names('panel');
    expect(ok.has('breaker7:single')).toBe(true);
    expect(ok.has('breaker12:yellow')).toBe(true);
    expect(names('panel', { doubleTap: true }).has('breaker7:double')).toBe(true);
    expect(names('panel', { undersizedWire: true }).has('breaker12:white')).toBe(true);
  });

  it('gives the water heater a cover that comes off and a flame behind it', () => {
    const { access } = createFixture(state('water-heater'));
    expect(access?.movers.map((m) => m.node.name)).toEqual(['burner-cover']);
    expect(access?.glow?.name).toBe('flame');
  });
});
