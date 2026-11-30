// Pure report scoring: the inspector's tags and verdict against the truth.
import type { Tag } from '../inspection/Clipboard';

export const POINTS = {
  correct: 100,
  wrongCite: 50,
  falseFlag: -75,
  missed: -50,
  verdictCorrect: 100,
  verdictWrong: -300,
  /** Taking the contractor's envelope. */
  bribeTaken: -250,
} as const;

export type Verdict = 'pass' | 'fail';

/**
 * - correct: cited a violation the item really has
 * - wrong-cite: flagged a defective item but cited the wrong violation
 * - missed: a defective item marked OK or left untagged
 * - false-flag: cited a violation on a compliant item
 * - cleared: a compliant item marked OK
 * - unchecked: a compliant item left untagged (no points either way)
 */
export type Outcome = 'correct' | 'wrong-cite' | 'missed' | 'false-flag' | 'cleared' | 'unchecked';
export const OUTCOMES: readonly Outcome[] = ['correct', 'wrong-cite', 'missed', 'false-flag', 'cleared', 'unchecked'];

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';

export interface ItemTruth {
  id: string;
  /** Violations the item actually has; empty when it is compliant. */
  violations: readonly string[];
}

export interface ItemResult {
  id: string;
  tag: Tag | undefined;
  violations: readonly string[];
  outcome: Outcome;
  points: number;
}

/** An envelope the contractor offered this run, and whether the inspector kept it. */
export interface BribeResult {
  amount: number;
  accepted: boolean;
}

export interface ReportScore {
  items: ItemResult[];
  verdict: Verdict;
  correctVerdict: Verdict;
  verdictPoints: number;
  /** The offered bribe, if any (null when none was offered). */
  bribe: BribeResult | null;
  /** `POINTS.bribeTaken` if the envelope was kept, else 0. */
  bribePoints: number;
  total: number;
  /** Best possible total: every defect cited correctly and the right verdict. */
  max: number;
  /** total / max, clamped to [0, 1]. */
  ratio: number;
  grade: Grade;
  counts: Record<Outcome, number>;
}

const OUTCOME_POINTS: Record<Outcome, number> = {
  correct: POINTS.correct,
  'wrong-cite': POINTS.wrongCite,
  missed: POINTS.missed,
  'false-flag': POINTS.falseFlag,
  cleared: 0,
  unchecked: 0,
};

export function scoreItem(truth: ItemTruth, tag: Tag | undefined): Outcome {
  const defective = truth.violations.length > 0;
  if (!defective) {
    if (!tag) return 'unchecked';
    return tag.kind === 'ok' ? 'cleared' : 'false-flag';
  }
  if (!tag || tag.kind === 'ok') return 'missed';
  return truth.violations.includes(tag.violationId) ? 'correct' : 'wrong-cite';
}

export function gradeFor(ratio: number): Grade {
  if (ratio >= 0.9) return 'A';
  if (ratio >= 0.8) return 'B';
  if (ratio >= 0.7) return 'C';
  if (ratio >= 0.6) return 'D';
  return 'F';
}

/**
 * Scores every item in `truth` order. Tags for ids not in `truth` are ignored. A kept bribe costs
 * `POINTS.bribeTaken` and requires a PASS verdict (throws otherwise); `max` doesn't change.
 */
export function scoreReport(
  truth: readonly ItemTruth[],
  tags: ReadonlyMap<string, Tag>,
  verdict: Verdict,
  bribe: BribeResult | null = null,
): ReportScore {
  if (bribe?.accepted && verdict !== 'pass') throw new Error('a kept bribe requires a PASS verdict');
  const counts = Object.fromEntries(OUTCOMES.map((o) => [o, 0])) as Record<Outcome, number>;
  const items = truth.map((t): ItemResult => {
    const tag = tags.get(t.id);
    const outcome = scoreItem(t, tag);
    counts[outcome]++;
    return { id: t.id, tag, violations: t.violations, outcome, points: OUTCOME_POINTS[outcome] };
  });
  const defects = truth.filter((t) => t.violations.length > 0).length;
  const correctVerdict: Verdict = defects > 0 ? 'fail' : 'pass';
  const verdictPoints = verdict === correctVerdict ? POINTS.verdictCorrect : POINTS.verdictWrong;
  const bribePoints = bribe?.accepted ? POINTS.bribeTaken : 0;
  const total = items.reduce((s, i) => s + i.points, 0) + verdictPoints + bribePoints;
  const max = defects * POINTS.correct + POINTS.verdictCorrect;
  const ratio = Math.min(1, Math.max(0, total / max));
  return { items, verdict, correctVerdict, verdictPoints, bribe, bribePoints, total, max, ratio, grade: gradeFor(ratio), counts };
}
