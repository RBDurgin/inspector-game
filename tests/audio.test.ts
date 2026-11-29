import { describe, expect, it } from 'vitest';
import { STRIDE, StepCadence, type Gait } from '../src/audio/footsteps';
import { GRADE_JINGLES, noteHz } from '../src/audio/jingles';

/** Walks `metres` in frames of `perFrame` metres and counts footsteps. */
function countSteps(metres: number, perFrame: number, gait: Gait, cadence = new StepCadence()): number {
  let steps = 0;
  for (let d = 0; d < metres - 1e-9; d += perFrame) if (cadence.advance(perFrame, gait)) steps++;
  return steps;
}

describe('StepCadence', () => {
  it('steps once per stride, whatever the frame rate', () => {
    for (const gait of ['crouch', 'walk', 'sprint'] as const) {
      const metres = STRIDE[gait] * 20;
      const slow = countSteps(metres, 0.05, gait);
      const fast = countSteps(metres, 0.01, gait);
      expect(Math.abs(slow - 20)).toBeLessThanOrEqual(1);
      expect(Math.abs(fast - 20)).toBeLessThanOrEqual(1);
    }
  });

  it('crouching steps more often than sprinting over the same distance', () => {
    expect(countSteps(10, 0.02, 'crouch')).toBeGreaterThan(countSteps(10, 0.02, 'sprint'));
  });

  it('is silent standing still, and starts with a quick first step', () => {
    const c = new StepCadence();
    for (let i = 0; i < 100; i++) expect(c.advance(0, 'walk')).toBe(false);
    // The first step comes well before a full stride.
    let d = 0;
    while (!c.advance(0.01, 'walk')) d += 0.01;
    expect(d).toBeLessThan(STRIDE.walk * 0.5);
  });

  it('resets after stopping', () => {
    const c = new StepCadence();
    countSteps(STRIDE.walk * 0.6, 0.01, 'walk', c);
    c.advance(0, 'walk');
    let d = 0;
    while (!c.advance(0.01, 'walk')) d += 0.01;
    expect(d).toBeLessThan(STRIDE.walk * 0.5);
  });
});

describe('jingles', () => {
  it('maps A4 to 440 Hz and an octave to double', () => {
    expect(noteHz(0)).toBe(440);
    expect(noteHz(12)).toBeCloseTo(880);
  });

  it('good grades end higher than they start; F ends lower', () => {
    const rise = (g: 'A' | 'B' | 'F') => GRADE_JINGLES[g].at(-1)!.semi - GRADE_JINGLES[g][0]!.semi;
    expect(rise('A')).toBeGreaterThan(0);
    expect(rise('B')).toBeGreaterThan(0);
    expect(rise('F')).toBeLessThan(0);
  });

  it('notes are in time order and short', () => {
    for (const notes of Object.values(GRADE_JINGLES)) {
      expect(notes.length).toBeGreaterThan(0);
      for (let i = 1; i < notes.length; i++) expect(notes[i]!.at).toBeGreaterThan(notes[i - 1]!.at);
      const end = Math.max(...notes.map((n) => n.at + n.dur));
      expect(end).toBeLessThan(1.5);
    }
  });
});
