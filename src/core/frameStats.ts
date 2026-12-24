// Pure frame-time averaging for the `?debug=1` readout (no three.js).

/** How often the readout refreshes, in milliseconds. */
export const STATS_INTERVAL_MS = 500;

export interface FrameAverage {
  fps: number;
  frameMs: number;
}

export class FrameStats {
  private total = 0;
  private frames = 0;

  /** Feeds one frame's duration; returns the average once an interval has filled, else null. */
  add(ms: number): FrameAverage | null {
    this.total += ms;
    this.frames += 1;
    if (this.total < STATS_INTERVAL_MS) return null;
    const frameMs = this.total / this.frames;
    this.total = 0;
    this.frames = 0;
    return { fps: 1000 / frameMs, frameMs };
  }
}
