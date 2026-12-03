import { describe, expect, it } from 'vitest';
import { TOOL_IDS } from '../src/inspection/tools/types';
import {
  addPoses,
  bladeLength,
  bob,
  bobPhase,
  equipPose,
  MAX_BLADE,
  NOPE_DURATION,
  nopeAnim,
  plateau,
  REST,
  testerLights,
  USE_DURATION,
  useAnim,
  type ViewPose,
} from '../src/player/viewAnim';

const near = (a: ViewPose, b: ViewPose) => {
  for (const k of ['dx', 'dy', 'dz', 'pitch', 'roll', 'extend'] as const) expect(a[k], k).toBeCloseTo(b[k], 6);
  expect(a.lit).toBe(b.lit);
};

/** Samples a curve over its duration. */
const samples = (f: (t: number) => ViewPose, dur: number) =>
  Array.from({ length: 101 }, (_, i) => f((i / 100) * dur));

describe('use animations', () => {
  it('start and end at rest for every tool, and stay at rest outside their duration', () => {
    for (const tool of TOOL_IDS) {
      const dur = USE_DURATION[tool];
      near(useAnim(tool, 0), REST);
      near(useAnim(tool, dur), REST);
      near(useAnim(tool, -1), REST);
      near(useAnim(tool, dur + 1), REST);
      // ...and nearly at rest just inside both ends, so nothing snaps.
      for (const t of [1e-4, dur - 1e-4]) {
        const p = useAnim(tool, t);
        expect(Math.abs(p.dz) + Math.abs(p.pitch) + Math.abs(p.roll) + p.extend, `${tool} at ${t}`).toBeLessThan(0.01);
      }
    }
  });

  it('keep every tool within a small reach of its rest pose', () => {
    for (const tool of TOOL_IDS) {
      for (const p of samples((t) => useAnim(tool, t), USE_DURATION[tool])) {
        expect(Math.hypot(p.dx, p.dy, p.dz), tool).toBeLessThan(0.2);
        expect(Math.abs(p.pitch) + Math.abs(p.roll), tool).toBeLessThan(0.3);
        expect(p.extend).toBeGreaterThanOrEqual(0);
        expect(p.extend).toBeLessThanOrEqual(1);
      }
    }
  });

  it('run the tape all the way out once, and light the tester and the meter only while they read', () => {
    const tape = samples((t) => useAnim('tape', t), USE_DURATION.tape);
    expect(Math.max(...tape.map((p) => p.extend))).toBeCloseTo(1, 2);
    for (const tool of ['tester', 'moisture'] as const) {
      const ps = samples((t) => useAnim(tool, t), USE_DURATION[tool]);
      expect(ps.some((p) => p.lit), tool).toBe(true);
      expect(ps[1]!.lit, tool).toBe(false);
      expect(ps[99]!.lit, tool).toBe(false);
    }
    for (const tool of ['tape', 'level', 'flashlight'] as const) {
      expect(samples((t) => useAnim(tool, t), USE_DURATION[tool]).some((p) => p.lit), tool).toBe(false);
    }
  });

  it('shakes on a refusal, then rests', () => {
    near(nopeAnim(0), REST);
    near(nopeAnim(NOPE_DURATION), REST);
    expect(samples(nopeAnim, NOPE_DURATION).some((p) => Math.abs(p.roll) > 0.02)).toBe(true);
  });
});

describe('equip, sway, and blade', () => {
  it('raises the tool from below the screen', () => {
    expect(equipPose(0).dy).toBeLessThan(-0.2);
    near(equipPose(1), REST);
    expect(equipPose(0.5).dy).toBeGreaterThan(equipPose(0.25).dy);
  });

  it('sways only while moving, more at a sprint', () => {
    for (const phase of [0, 1, 2.5]) {
      const b = bob(phase, 0);
      expect(Math.abs(b.dx) + Math.abs(b.dy)).toBe(0);
    }
    expect(Math.abs(bob(Math.PI / 2, 1.7).dx)).toBeGreaterThan(Math.abs(bob(Math.PI / 2, 1).dx));
    expect(bobPhase(0, 0, 0.75)).toBe(0);
    expect(bobPhase(0, 1.5, 0.75)).toBeCloseTo(2 * Math.PI);
  });

  it('reaches the tape toward the target, within limits', () => {
    expect(bladeLength(0)).toBe(0.05);
    expect(bladeLength(1)).toBeCloseTo(0.55);
    expect(bladeLength(10)).toBe(MAX_BLADE);
  });

  it('plateaus up, holds, and comes down', () => {
    expect(plateau(0, 0.2, 0.2)).toBe(0);
    expect(plateau(0.5, 0.2, 0.2)).toBe(1);
    expect(plateau(1, 0.2, 0.2)).toBe(0);
  });

  it('adds poses and ORs the lights', () => {
    const p = addPoses({ dx: 0.1, lit: false, extend: 0.3 }, { dx: 0.2, lit: true, extend: 0.6 });
    expect(p.dx).toBeCloseTo(0.3);
    expect(p.extend).toBe(0.6);
    expect(p.lit).toBe(true);
  });
});

describe('testerLights', () => {
  it("reads like a real tester's chart", () => {
    expect(testerLights('ok')).toEqual([false, true, true]);
    expect(testerLights('open-ground')).toEqual([false, true, false]);
    expect(testerLights('reversed')).toEqual([true, true, false]);
  });
});
