// Pure: what a finished job does to the career. Reputation follows the grade, the fee is paid, kept envelopes pay
// cash but stay on the books, and every later job rolls a seeded audit for each one until its window closes.
import { mulberry32, streamSeed } from '../scoring/seed';
import type { BribeResult, Grade, ReportScore } from '../scoring/scoring';
import type { Difficulty } from '../scoring/seed';
import type { JobOffer } from './jobs';
import { claimsAfter, followUpPay, visitOf, type VisitResult } from './reinspect';
import {
  HISTORY_MAX,
  RANK_INFO,
  RANKS,
  REPUTATION,
  type ActiveJob,
  type AuditHit,
  type CareerProfile,
  type JobRecord,
  type OpenBribe,
  type Rank,
} from './profile';

/** Reputation per grade, before the difficulty multiplier on gains. */
export const GRADE_REP: Record<Grade, number> = { A: 8, B: 5, C: 2, D: -4, F: -10 };

/** Harder jobs earn more reputation; losses aren't scaled. */
export const DIFFICULTY_REP: Record<Difficulty, number> = { easy: 0.75, normal: 1, hard: 1.5 };

/** The share of the offered fee paid per grade. */
export const GRADE_PAY: Record<Grade, number> = { A: 1, B: 0.9, C: 0.75, D: 0.5, F: 0.25 };

/** Turning down an envelope gets around. */
export const DECLINE_REP = 2;

/** Below a rank's threshold by more than this, you're demoted (so one bad job doesn't bounce you). */
export const DEMOTE_MARGIN = 8;

export const AUDIT = {
  /** Chance, per later job, that an audit finds a kept envelope. */
  chance: 0.2,
  /** Jobs after the one it was taken on during which an envelope can still be found. */
  window: 5,
  rep: -30,
  /** The fine, as a multiple of the envelope. */
  fineMult: 2,
} as const;

const AUDIT_SALT = 0xa0d1;

/**
 * The job's result, as the career needs it. The verdict and items, when given, decide whether the house gets a
 * follow-up visit.
 */
export type JobScore = Pick<ReportScore, 'grade' | 'total' | 'max'> & Partial<VisitResult>;

export function clampRep(r: number): number {
  return Math.min(REPUTATION.max, Math.max(REPUTATION.min, Math.round(r)));
}

/** The reputation change for a grade at a difficulty (before bribes and audits). */
export function gradeRep(grade: Grade, difficulty: Difficulty): number {
  const r = GRADE_REP[grade];
  return r > 0 ? Math.round(r * DIFFICULTY_REP[difficulty]) : r;
}

/**
 * The rank after a reputation change: promoted as far as the reputation reaches, demoted while it's more than
 * `DEMOTE_MARGIN` below the current rank's threshold.
 */
export function rankFor(current: Rank, reputation: number): Rank {
  let i = RANKS.indexOf(current);
  while (i + 1 < RANKS.length && reputation >= RANK_INFO[RANKS[i + 1]!].minRep) i++;
  while (i > 0 && reputation < RANK_INFO[RANKS[i]!].minRep - DEMOTE_MARGIN) i--;
  return RANKS[i]!;
}

/** Whether the audit run on job `jobNo` (with seed `jobSeed`) finds the envelope taken on `bribe.job`. */
export function auditFinds(jobSeed: number, jobNo: number, bribe: OpenBribe): boolean {
  const rng = mulberry32(streamSeed(streamSeed(jobSeed, AUDIT_SALT), bribe.job * 1009 + jobNo));
  return rng() < AUDIT.chance;
}

/** Whether `job` is the profile's job in progress (same site, seed, difficulty, and visit). */
export function isActiveJob(
  profile: CareerProfile,
  job: Pick<ActiveJob, 'site' | 'seed' | 'difficulty'> & Partial<Pick<ActiveJob, 'revisit'>>,
): boolean {
  const a = profile.activeJob;
  return (
    a !== null &&
    a.site === job.site &&
    a.seed === job.seed &&
    a.difficulty === job.difficulty &&
    visitOf(a.revisit) === visitOf(job.revisit ?? null)
  );
}

/**
 * Takes a job from the desk: it becomes the job in progress until it's filed or forfeited. With a job already in
 * progress, the profile comes back unchanged (finish or forfeit that one first).
 */
export function startJob(profile: CareerProfile, job: JobOffer): CareerProfile {
  if (profile.activeJob) return profile;
  const { site, seed, difficulty, pay } = job;
  // Taking another job passes up the follow-up: someone else gets sent.
  return { ...profile, activeJob: { site, seed, difficulty, pay, revisit: null }, followUp: null };
}

/** Takes the booked re-inspection: it becomes the job in progress. Unchanged if none is booked or one is running. */
export function startFollowUp(profile: CareerProfile): CareerProfile {
  if (profile.activeJob || !profile.followUp) return profile;
  return { ...profile, activeJob: profile.followUp, followUp: null };
}

/**
 * Walks off the job in progress: filed as a no-show F (the F's reputation, no fee, no envelope). Audits on earlier
 * envelopes still roll, since the job number is used up. Unchanged if no job is in progress.
 */
export function forfeitJob(profile: CareerProfile): CareerProfile {
  const job = profile.activeJob;
  if (!job) return profile;
  return fileJob(profile, job, { grade: 'F', total: 0, max: 0 }, null, true);
}

/**
 * Files a finished job: audits on earlier envelopes first, then the grade's reputation and fee, then this job's
 * envelope (kept: cash now, an audit risk later; declined: a little reputation). Returns a new profile with the
 * job's record appended to the history.
 */
export function applyResult(
  profile: CareerProfile,
  job: JobOffer | ActiveJob,
  score: JobScore,
  bribe: BribeResult | null,
): CareerProfile {
  return fileJob(profile, job, score, bribe, false);
}

function fileJob(
  profile: CareerProfile,
  job: JobOffer | ActiveJob,
  score: JobScore,
  bribe: BribeResult | null,
  noShow: boolean,
): CareerProfile {
  const no = profile.jobsDone + 1;
  const audits: AuditHit[] = [];
  const cleared: number[] = [];
  const open: OpenBribe[] = [];
  for (const b of profile.openBribes) {
    if (auditFinds(job.seed, no, b)) {
      audits.push({ fromJob: b.job, amount: b.amount, fine: b.amount * AUDIT.fineMult, rep: AUDIT.rep });
    } else if (no - b.job >= AUDIT.window) {
      cleared.push(b.job);
    } else {
      open.push(b);
    }
  }
  const kept = bribe?.accepted ? bribe.amount : 0;
  const declined = bribe !== null && !bribe.accepted;
  if (kept > 0) open.push({ job: no, amount: kept });

  const pay = noShow ? 0 : Math.round(job.pay * GRADE_PAY[score.grade]);
  const fines = audits.reduce((s, a) => s + a.fine, 0);
  const cash = Math.max(0, profile.cash + pay + kept - fines);
  const rawRep =
    gradeRep(score.grade, job.difficulty) + (declined ? DECLINE_REP : 0) + audits.reduce((s, a) => s + a.rep, 0);
  const reputation = clampRep(profile.reputation + rawRep);
  const rank = rankFor(profile.rank, reputation);

  const revisit = 'revisit' in job ? job.revisit : null;
  const claims =
    !noShow && score.verdict && score.correctVerdict && score.items
      ? claimsAfter({ verdict: score.verdict, correctVerdict: score.correctVerdict, items: score.items }, revisit)
      : null;
  const followUp: ActiveJob | null = claims
    ? {
        site: job.site,
        seed: job.seed,
        difficulty: job.difficulty,
        pay: followUpPay(job.pay),
        revisit: { fromJob: revisit?.fromJob ?? no, claims: [...(revisit?.claims ?? []), claims] },
      }
    : null;

  const record: JobRecord = {
    no,
    site: job.site,
    seed: job.seed,
    difficulty: job.difficulty,
    grade: score.grade,
    total: score.total,
    max: score.max,
    repDelta: reputation - profile.reputation,
    pay,
    bribeKept: kept,
    bribeDeclined: declined,
    audits,
    cleared,
    rankBefore: profile.rank,
    rankAfter: rank,
    cashDelta: cash - profile.cash,
    noShow,
    visit: visitOf(revisit),
    followUp: followUp !== null,
  };
  return {
    ...profile,
    rank,
    reputation,
    cash,
    jobsDone: no,
    history: [...profile.history, record].slice(-HISTORY_MAX),
    openBribes: open,
    activeJob: null,
    followUp,
  };
}

const money = (n: number): string => `$${n.toLocaleString('en-US')}`;
const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

/** Plain-language lines for a filed job (the report's career box and the desk's "last job"). */
export function describeRecord(r: JobRecord): string[] {
  const lines = r.noShow
    ? [`No-show: walked off the job before filing a report. No fee · reputation ${signed(r.repDelta)}`]
    : [`Fee ${money(r.pay)} · reputation ${signed(r.repDelta)}`];
  if (r.visit > 1) lines.unshift(`Re-inspection, visit ${r.visit}.`);
  if (r.followUp) lines.push('Follow-up visit booked: the contractor will call when the fixes are in.');
  if (r.bribeKept > 0) lines.push(`Envelope pocketed: ${money(r.bribeKept)}. It stays on the books for ${AUDIT.window} jobs.`);
  if (r.bribeDeclined) lines.push(`Turned down an envelope (+${DECLINE_REP} reputation).`);
  for (const a of r.audits) {
    lines.push(`AUDIT: the ${money(a.amount)} envelope from job #${a.fromJob} surfaced. Fined ${money(a.fine)}, reputation ${a.rep}.`);
  }
  for (const j of r.cleared) lines.push(`The envelope from job #${j} is past the audit window.`);
  const before = RANKS.indexOf(r.rankBefore);
  const after = RANKS.indexOf(r.rankAfter);
  if (after > before) lines.push(`Promoted to ${RANK_INFO[r.rankAfter].title}!`);
  else if (after < before) lines.push(`Demoted to ${RANK_INFO[r.rankAfter].title}.`);
  return lines;
}

/** The next rank and the reputation it needs, or null at the top. */
export function nextRank(rank: Rank): { rank: Rank; minRep: number } | null {
  const next = RANKS[RANKS.indexOf(rank) + 1];
  return next ? { rank: next, minRep: RANK_INFO[next].minRep } : null;
}
