// Pure: the short tune played with the report, chosen by grade. Notes are semitones from A4 (440 Hz).
import type { Grade } from '../scoring/scoring';

export interface Note {
  /** Semitones from A4. */
  semi: number;
  /** Start time in seconds from the jingle's start. */
  at: number;
  /** Length in seconds. */
  dur: number;
}

export function noteHz(semi: number): number {
  return 440 * 2 ** (semi / 12);
}

const seq = (semis: readonly number[], step: number, dur: number): Note[] =>
  semis.map((semi, i) => ({ semi, at: i * step, dur }));

/** A and B rise to a major chord; C and D are a shrug; F slides down. */
export const GRADE_JINGLES: Record<Grade, readonly Note[]> = {
  A: seq([3, 7, 10, 15], 0.11, 0.3),
  B: seq([3, 7, 10], 0.12, 0.28),
  C: seq([3, 5, 3], 0.14, 0.2),
  D: seq([3, 2], 0.18, 0.25),
  F: seq([3, 2, 1, -2], 0.22, 0.32),
};
