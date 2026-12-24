// Pure adaptive resolution (no three.js): lowers the render pixel ratio when frames run slow.

/** The most pixels per CSS pixel the game renders, however dense the screen. */
export const MAX_PIXEL_RATIO = 1.5;
/** The ratios it can drop to, in order. */
const LOWER_RATIOS = [1.25, 1, 0.75] as const;
/** An average frame slower than this (about 45 fps) is slow. */
export const SLOW_FRAME_MS = 22;
/** A frame this long is a stall (a tab switch, say), not the renderer's speed. */
export const GAP_MS = 500;
/** Time ignored at the start of a run (shaders compiling, buffers uploading). */
export const WARMUP_MS = 1500;
/** Time ignored after the ratio changes, while the buffers resize. */
export const SETTLE_MS = 500;
/** How much frame time is averaged for each decision. */
export const WINDOW_MS = 2000;
/** The whole ladder has to make frames at least this much quicker to be worth the blur. */
export const MIN_GAIN = 0.1;

/**
 * Steps down one ratio per slow window and never climbs during a run, so it can't oscillate. If the frames are still
 * slow at the bottom and barely quicker than at the start, the limit isn't pixels (a slow CPU, or a browser capping
 * the frame rate), so it restores the starting ratio and stops. The gain is judged over the whole ladder, not per
 * step, because vsync can hide one step's saving.
 */
export class AdaptiveResolution {
  private readonly ladder: readonly number[];
  private step = 0;
  private wait = WARMUP_MS;
  private total = 0;
  private frames = 0;
  /** The average frame time before the first step down. */
  private startMs = 0;
  private done = false;

  constructor(deviceRatio: number) {
    const start = Math.min(deviceRatio, MAX_PIXEL_RATIO);
    this.ladder = [start, ...LOWER_RATIOS.filter((r) => r < start)];
  }

  get ratio(): number {
    return this.ladder[this.step]!;
  }

  /** Feeds one frame's duration; returns the new pixel ratio when it should change, else null. */
  sample(ms: number): number | null {
    if (this.done || ms <= 0 || ms > GAP_MS) return null;
    if (this.wait > 0) {
      this.wait -= ms;
      return null;
    }
    this.total += ms;
    this.frames += 1;
    if (this.total < WINDOW_MS) return null;
    const avg = this.total / this.frames;
    this.total = 0;
    this.frames = 0;
    if (avg <= SLOW_FRAME_MS) return null;
    if (this.step + 1 < this.ladder.length) {
      if (this.step === 0) this.startMs = avg;
      this.step += 1;
      this.wait = SETTLE_MS;
      return this.ratio;
    }
    this.done = true;
    if (this.step === 0 || avg <= this.startMs * (1 - MIN_GAIN)) return null;
    this.step = 0;
    return this.ratio;
  }
}
