import { describe, expect, it } from 'vitest';
import { FIXTURE_SPECS, fixtureBox, fixtureColliders, fixtureHitbox, quarterTurn } from '../src/world/fixtures/specs';
import type { InspectableDef } from '../src/world/levelTypes';

const def = (rotY: number): InspectableDef => ({
  id: 't',
  name: 'Test',
  fixture: 'sink', // 0.9 w × 0.9 h × 0.6 d
  transform: { pos: { x: 10, y: 0, z: 20 }, rotY },
});

describe('fixtureBox', () => {
  it('extends the depth toward the facing direction', () => {
    expect(fixtureBox(def(0))).toMatchObject({ minX: 9.55, maxX: 10.45, minZ: 20, maxZ: 20.6, minY: 0, maxY: 0.9 });
    expect(fixtureBox(def(90))).toMatchObject({ minX: 10, maxX: 10.6, minZ: 19.55, maxZ: 20.45 });
    expect(fixtureBox(def(180))).toMatchObject({ minX: 9.55, maxX: 10.45, minZ: 19.4, maxZ: 20 });
    expect(fixtureBox(def(-90))).toMatchObject({ minX: 9.4, maxX: 10, minZ: 19.55, maxZ: 20.45 });
  });

  it('grows the hitbox by the pad on every side', () => {
    const raw = fixtureBox(def(0));
    const hit = fixtureHitbox(def(0));
    const pad = FIXTURE_SPECS.sink.hitPad;
    expect(hit.minX).toBeCloseTo(raw.minX - pad);
    expect(hit.maxY).toBeCloseTo(raw.maxY + pad);
    expect(hit.minZ).toBeCloseTo(raw.minZ - pad);
    expect(hit.maxZ).toBeCloseTo(raw.maxZ + pad);
  });

  it('rejects rotations that are not quarter turns', () => {
    expect(quarterTurn(-90)).toBe(270);
    expect(quarterTurn(450)).toBe(90);
    expect(() => quarterTurn(45)).toThrow();
  });

  it('only solid fixtures produce colliders', () => {
    const outlet: InspectableDef = { id: 'o', name: 'O', fixture: 'outlet', transform: { pos: { x: 0, y: 1, z: 0 } } };
    expect(fixtureColliders([def(0), outlet])).toHaveLength(1);
  });
});
