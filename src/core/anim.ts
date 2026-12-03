// Pure animation helpers shared by the door rigs and the held-tool view model.

export const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Moves `cur` toward `target` by at most `rate * dt`, never past it. */
export function approach(cur: number, target: number, rate: number, dt: number): number {
  const step = Math.max(0, rate * dt);
  if (cur < target) return Math.min(target, cur + step);
  return Math.max(target, cur - step);
}

export const easeOutCubic = (t: number): number => {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
};

export const easeInOutQuad = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
};

/** 0 → 1 → 0 over t ∈ [0, 1], peaking at `peakAt`, smooth at both ends. */
export function pulse(t: number, peakAt = 0.5): number {
  const x = clamp01(t);
  if (x <= peakAt) return easeInOutQuad(peakAt === 0 ? 1 : x / peakAt);
  return 1 - easeInOutQuad((x - peakAt) / (1 - peakAt));
}
