// Pure unit conversion and formatting for tool readings. The world is in meters; inspectors talk in feet and inches.

export const M_PER_IN = 0.0254;
export const M_PER_FT = 12 * M_PER_IN;

export const metersToInches = (m: number): number => m / M_PER_IN;

/** "7 in", "3 ft 4 in", "12 ft 0 in" (rounded to the nearest inch). */
export function formatLength(meters: number): string {
  const total = Math.round(metersToInches(Math.abs(meters)));
  if (total < 12) return `${total} in`;
  return `${Math.floor(total / 12)} ft ${total % 12} in`;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Inches as a mixed fraction rounded to the nearest 1/16: 0.25 → `1/4"`, 1.5 → `1 1/2"`, 0 → `0"`. Sign is dropped. */
export function formatInches(inches: number): string {
  const sixteenths = Math.round(Math.abs(inches) * 16);
  const whole = Math.floor(sixteenths / 16);
  const rem = sixteenths % 16;
  if (rem === 0) return `${whole}"`;
  const g = gcd(rem, 16);
  const frac = `${rem / g}/${16 / g}`;
  return whole === 0 ? `${frac}"` : `${whole} ${frac}"`;
}

/** Rounds to the 1/16" resolution of a torpedo level's gauge, so "dead level" readings are exactly 0. */
export const roundToSixteenth = (inches: number): number => Math.round(inches * 16) / 16;
