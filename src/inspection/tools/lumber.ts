// Pure: nominal lumber names for actual depths, for readings like `5 1/2" (2x6)`.
import { formatInches } from './units';

const NOMINAL: readonly [number, string][] = [
  [3.5, '2x4'],
  [5.5, '2x6'],
  [7.25, '2x8'],
  [9.25, '2x10'],
  [11.25, '2x12'],
];

/** `5 1/2" (2x6)`, or just `6"` for a depth that isn't standard dimensional lumber. */
export function lumberDepth(inches: number): string {
  const nominal = NOMINAL.find(([d]) => Math.abs(d - inches) < 1e-6)?.[1];
  return nominal ? `${formatInches(inches)} (${nominal})` : formatInches(inches);
}
