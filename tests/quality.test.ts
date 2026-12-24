import { describe, expect, it } from 'vitest';
import { FrameStats } from '../src/core/frameStats';
import { AdaptiveResolution, GAP_MS, MAX_PIXEL_RATIO, WARMUP_MS } from '../src/core/quality';

/** Runs `seconds` of frames whose duration depends on the current ratio; returns every ratio change. */
function run(r: AdaptiveResolution, seconds: number, frameMs: (ratio: number) => number): number[] {
  const changes: number[] = [];
  for (let t = 0; t < seconds * 1000; ) {
    const ms = frameMs(r.ratio);
    const next = r.sample(ms);
    if (next !== null) changes.push(next);
    t += ms;
  }
  return changes;
}

describe('adaptive resolution', () => {
  it('starts at the screen ratio, capped', () => {
    expect(new AdaptiveResolution(1).ratio).toBe(1);
    expect(new AdaptiveResolution(2).ratio).toBe(MAX_PIXEL_RATIO);
    expect(new AdaptiveResolution(3).ratio).toBe(MAX_PIXEL_RATIO);
  });

  it('leaves a fast machine alone', () => {
    expect(run(new AdaptiveResolution(2), 30, () => 16.7)).toEqual([]);
  });

  it('steps down only as far as it needs to', () => {
    const r = new AdaptiveResolution(2);
    expect(run(r, 30, (ratio) => 14 * ratio * ratio)).toEqual([1.25]);
  });

  it('keeps the lowest ratio when it helps, even if frames stay slow', () => {
    const r = new AdaptiveResolution(2);
    expect(run(r, 60, (ratio) => 40 * ratio)).toEqual([1.25, 1, 0.75]);
    expect(r.ratio).toBe(0.75);
  });

  it('gets past a step that vsync hides', () => {
    const r = new AdaptiveResolution(2);
    expect(run(r, 60, (ratio) => (ratio > 1 ? 33.3 : 16.7))).toEqual([1.25, 1]);
  });

  it('restores the starting ratio when pixels are not the limit, and stops', () => {
    const r = new AdaptiveResolution(2);
    expect(run(r, 60, () => 33.3)).toEqual([1.25, 1, 0.75, 1.5]);
    expect(run(r, 60, () => 80)).toEqual([]);
  });

  it('never goes below the screen ratio ladder', () => {
    const r = new AdaptiveResolution(0.5);
    expect(run(r, 30, () => 50)).toEqual([]);
    expect(r.ratio).toBe(0.5);
  });

  it('ignores the warm-up and stalls', () => {
    const r = new AdaptiveResolution(2);
    expect(run(r, WARMUP_MS / 1000, () => 100)).toEqual([]);
    for (let i = 0; i < 100; i++) expect(r.sample(GAP_MS + 1)).toBeNull();
    expect(run(r, 1, () => 16.7)).toEqual([]);
  });
});

describe('frame stats', () => {
  it('averages over an interval', () => {
    const s = new FrameStats();
    for (let i = 0; i < 24; i++) expect(s.add(20)).toBeNull();
    expect(s.add(20)).toEqual({ fps: 50, frameMs: 20 });
    expect(s.add(20)).toBeNull();
  });
});
