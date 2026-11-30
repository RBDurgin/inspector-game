import { describe, expect, it } from 'vitest';
import { POINTS, gradeFor, scoreItem, scoreReport, type ItemTruth } from '../src/scoring/scoring';
import type { Tag } from '../src/inspection/Clipboard';

const ok: Tag = { kind: 'ok' };
const cite = (violationId: string): Tag => ({ kind: 'violation', violationId });

const truth: ItemTruth[] = [
  { id: 'a', violations: ['E-POLARITY'] },
  { id: 'b', violations: ['P-S-TRAP'] },
  { id: 'c', violations: [] },
  { id: 'd', violations: [] },
];

describe('scoreItem', () => {
  it('classifies every case', () => {
    expect(scoreItem(truth[0]!, cite('E-POLARITY'))).toBe('correct');
    expect(scoreItem(truth[0]!, cite('E-OPEN-GROUND'))).toBe('wrong-cite');
    expect(scoreItem(truth[0]!, ok)).toBe('missed');
    expect(scoreItem(truth[0]!, undefined)).toBe('missed');
    expect(scoreItem(truth[2]!, cite('E-POLARITY'))).toBe('false-flag');
    expect(scoreItem(truth[2]!, ok)).toBe('cleared');
    expect(scoreItem(truth[2]!, undefined)).toBe('unchecked');
  });

  it('accepts any of several real violations', () => {
    const multi = { id: 'm', violations: ['E-POLARITY', 'E-COVER-PLATE'] };
    expect(scoreItem(multi, cite('E-COVER-PLATE'))).toBe('correct');
  });
});

describe('scoreReport', () => {
  it('scores a perfect report', () => {
    const tags = new Map([['a', cite('E-POLARITY')], ['b', cite('P-S-TRAP')], ['c', ok], ['d', ok]]);
    const r = scoreReport(truth, tags, 'fail');
    expect(r.correctVerdict).toBe('fail');
    expect(r.total).toBe(2 * POINTS.correct + POINTS.verdictCorrect);
    expect(r.max).toBe(r.total);
    expect(r.grade).toBe('A');
    expect(r.counts).toMatchObject({ correct: 2, cleared: 2 });
  });

  it('adds up wrong cites, false flags, misses, and unchecked items', () => {
    const tags = new Map([['a', cite('E-OPEN-GROUND')], ['c', cite('P-S-TRAP')]]);
    const r = scoreReport(truth, tags, 'fail');
    expect(r.items.map((i) => i.outcome)).toEqual(['wrong-cite', 'missed', 'false-flag', 'unchecked']);
    expect(r.total).toBe(POINTS.wrongCite + POINTS.missed + POINTS.falseFlag + POINTS.verdictCorrect);
    expect(r.total).toBe(25);
    expect(r.grade).toBe('F');
  });

  it('penalizes a wrong verdict heavily', () => {
    const tags = new Map([['a', cite('E-POLARITY')], ['b', cite('P-S-TRAP')]]);
    const pass = scoreReport(truth, tags, 'pass');
    expect(pass.verdictPoints).toBe(POINTS.verdictWrong);
    expect(pass.total).toBe(2 * POINTS.correct + POINTS.verdictWrong);
    expect(pass.ratio).toBe(0);
    expect(pass.grade).toBe('F');
  });

  it('a clean house: PASS is correct, false flags hurt', () => {
    const clean: ItemTruth[] = [{ id: 'x', violations: [] }, { id: 'y', violations: [] }];
    expect(scoreReport(clean, new Map(), 'pass')).toMatchObject({ correctVerdict: 'pass', total: 100, max: 100, grade: 'A' });
    expect(scoreReport(clean, new Map(), 'fail').total).toBe(POINTS.verdictWrong);
    expect(scoreReport(clean, new Map([['x', cite('E-GFCI')]]), 'pass').total).toBe(100 + POINTS.falseFlag);
  });

  it('ignores tags for unknown items', () => {
    const r = scoreReport(truth, new Map([['zzz', ok]]), 'fail');
    expect(r.items).toHaveLength(4);
  });
});

describe('gradeFor', () => {
  it('maps ratios to letters', () => {
    expect([1, 0.9, 0.85, 0.7, 0.65, 0.59, 0].map(gradeFor)).toEqual(['A', 'A', 'B', 'C', 'D', 'F', 'F']);
  });
});

describe('bribes', () => {
  const all = new Map([['a', cite('E-POLARITY')], ['b', cite('P-S-TRAP')]]);

  it('a kept envelope costs points on top of the verdict, and max is unchanged', () => {
    const r = scoreReport(truth, all, 'pass', { amount: 500, accepted: true });
    expect(r.bribePoints).toBe(POINTS.bribeTaken);
    expect(r.total).toBe(2 * POINTS.correct + POINTS.verdictWrong + POINTS.bribeTaken);
    expect(r.max).toBe(scoreReport(truth, all, 'fail').max);
    expect(r.bribe).toEqual({ amount: 500, accepted: true });
  });

  it('costs points even on a clean house where PASS is right', () => {
    const clean: ItemTruth[] = [{ id: 'x', violations: [] }];
    const r = scoreReport(clean, new Map(), 'pass', { amount: 200, accepted: true });
    expect(r.total).toBe(POINTS.verdictCorrect + POINTS.bribeTaken);
  });

  it('a declined envelope is shown but costs nothing', () => {
    const r = scoreReport(truth, all, 'fail', { amount: 500, accepted: false });
    expect(r.bribePoints).toBe(0);
    expect(r.total).toBe(scoreReport(truth, all, 'fail').total);
    expect(scoreReport(truth, all, 'fail').bribe).toBeNull();
  });

  it('a kept envelope requires a PASS', () => {
    expect(() => scoreReport(truth, all, 'fail', { amount: 500, accepted: true })).toThrow(/PASS/);
  });
});
