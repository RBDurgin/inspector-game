import { describe, expect, it } from 'vitest';
import { approach, clamp01, easeInOutQuad, easeOutCubic, lerp, pulse } from '../src/core/anim';

describe('anim', () => {
  it('approach steps toward the target without overshooting, either way', () => {
    expect(approach(0, 1, 2, 0.1)).toBeCloseTo(0.2);
    expect(approach(0.9, 1, 2, 0.1)).toBe(1);
    expect(approach(1, 0, 2, 0.1)).toBeCloseTo(0.8);
    expect(approach(0.05, 0, 2, 0.1)).toBe(0);
    expect(approach(0.5, 0.5, 2, 0.1)).toBe(0.5);
    expect(approach(0, 1, 2, -1)).toBe(0);
  });

  it('reaches the target in rate⁻¹ seconds of frames', () => {
    let t = 0;
    for (let i = 0; i < 25; i++) t = approach(t, 1, 1 / 0.4, 1 / 60);
    expect(t).toBe(1);
  });

  it('eases from 0 to 1, never going back, and clamps outside [0, 1]', () => {
    for (const ease of [easeOutCubic, easeInOutQuad]) {
      expect(ease(0)).toBe(0);
      expect(ease(1)).toBe(1);
      expect(ease(-1)).toBe(0);
      expect(ease(2)).toBe(1);
      let prev = 0;
      for (let i = 1; i <= 100; i++) {
        const v = ease(i / 100);
        expect(v).toBeGreaterThanOrEqual(prev);
        prev = v;
      }
    }
  });

  it('pulses 0 → 1 → 0', () => {
    expect(pulse(0)).toBe(0);
    expect(pulse(0.5)).toBe(1);
    expect(pulse(1)).toBe(0);
    expect(pulse(0.2, 0.2)).toBe(1);
    expect(pulse(0, 0)).toBe(1);
  });

  it('lerps and clamps', () => {
    expect(lerp(2, 4, 0.5)).toBe(3);
    expect(clamp01(-0.1)).toBe(0);
    expect(clamp01(0.3)).toBe(0.3);
    expect(clamp01(7)).toBe(1);
  });
});
