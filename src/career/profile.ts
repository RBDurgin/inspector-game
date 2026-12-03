// Pure: the career profile, its ranks, and its (de)serialization. Storage lives in `storage.ts`, the only impure
// piece of the career.
import type { Grade } from '../scoring/scoring';
import { DIFFICULTIES, type Difficulty } from '../scoring/seed';
import { MAX_VISITS, type Revisit } from './reinspect';

export const PROFILE_VERSION = 3;

export type Rank = 'trainee' | 'inspector' | 'senior' | 'chief';
export const RANKS: readonly Rank[] = ['trainee', 'inspector', 'senior', 'chief'];

export interface RankInfo {
  title: string;
  /** Reputation needed to be promoted into this rank. */
  minRep: number;
  /** Multiplies the fee of every job offered at this rank. */
  payMult: number;
}

export const RANK_INFO: Record<Rank, RankInfo> = {
  trainee: { title: 'Trainee Inspector', minRep: 0, payMult: 1 },
  inspector: { title: 'Inspector', minRep: 25, payMult: 1.25 },
  senior: { title: 'Senior Inspector', minRep: 55, payMult: 1.6 },
  chief: { title: 'Chief Inspector', minRep: 80, payMult: 2 },
};

export const REPUTATION = { min: 0, max: 100, start: 10 } as const;

export const NAME_MAX = 24;
export const DEFAULT_NAME = 'New Hire';

const GRADES: readonly Grade[] = ['A', 'B', 'C', 'D', 'F'];

/** An audit that caught an earlier envelope. */
export interface AuditHit {
  /** The job the envelope was taken on. */
  fromJob: number;
  amount: number;
  /** Cash taken back (the fine). */
  fine: number;
  /** Reputation lost (negative). */
  rep: number;
}

/** One finished job, as the office's history shows it. */
export interface JobRecord {
  /** 1-based job number. */
  no: number;
  site: string;
  seed: number;
  difficulty: Difficulty;
  grade: Grade;
  total: number;
  max: number;
  /** Reputation change from this job, audits included. */
  repDelta: number;
  /** The inspection fee paid. */
  pay: number;
  /** The envelope kept this job, in dollars (0 if none). */
  bribeKept: number;
  bribeDeclined: boolean;
  audits: AuditHit[];
  /** Envelopes from earlier jobs that are now past the audit window (job numbers). */
  cleared: number[];
  rankBefore: Rank;
  rankAfter: Rank;
  /** Cash change from this job: fee + envelope − fines. */
  cashDelta: number;
  /** Walked off the job before submitting a report: filed as an F with no fee. */
  noShow: boolean;
  /** 1 for a first inspection, 2+ for a re-inspection of the same house. */
  visit: number;
  /** This visit booked a follow-up (a correct FAIL with something cited correctly). */
  followUp: boolean;
}

/** The job taken from the desk and not yet filed (the same fields as a desk offer). */
export interface ActiveJob {
  site: string;
  seed: number;
  difficulty: Difficulty;
  pay: number;
  /** Set on a re-inspection: which job it follows up and what was claimed fixed. Null on a first visit. */
  revisit: Revisit | null;
}

/** A kept envelope that an audit can still find. */
export interface OpenBribe {
  job: number;
  amount: number;
}

export interface CareerProfile {
  version: typeof PROFILE_VERSION;
  name: string;
  /** Seeds the job offers (with `jobsDone`), so a reload shows the same desk. */
  seed: number;
  rank: Rank;
  reputation: number;
  cash: number;
  jobsDone: number;
  /** Oldest first; capped at `HISTORY_MAX`. */
  history: JobRecord[];
  openBribes: OpenBribe[];
  /** The job in progress: set when one is taken, cleared when it's filed or forfeited. */
  activeJob: ActiveJob | null;
  /** A re-inspection booked by the last job, offered on the next desk only (its `revisit` is always set). */
  followUp: ActiveJob | null;
}

export const HISTORY_MAX = 25;

export function newProfile(seed: number, name = DEFAULT_NAME): CareerProfile {
  return {
    version: PROFILE_VERSION,
    name: cleanName(name),
    seed: seed >>> 0,
    rank: 'trainee',
    reputation: REPUTATION.start,
    cash: 0,
    jobsDone: 0,
    history: [],
    openBribes: [],
    activeJob: null,
    followUp: null,
  };
}

/** Trims and caps a name; blank becomes the default. */
export function cleanName(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  return t || DEFAULT_NAME;
}

export function serialize(p: CareerProfile): string {
  return JSON.stringify(p);
}

/** Upgrades a profile saved at version `from` to `from + 1`. */
export type Migration = (old: Record<string, unknown>) => Record<string, unknown>;
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // v2: a job in progress (none, for a v1 save) and no-show records (no v1 record was one).
  1: (o) => ({
    ...o,
    activeJob: null,
    history: Array.isArray(o.history) ? o.history.map((r: unknown) => (isObj(r) ? { ...r, noShow: false } : r)) : o.history,
  }),
  // v3: re-inspections. No follow-up booked, every record a first visit, and a job in progress a first visit.
  2: (o) => ({
    ...o,
    followUp: null,
    activeJob: isObj(o.activeJob) ? { ...o.activeJob, revisit: null } : o.activeJob,
    history: Array.isArray(o.history)
      ? o.history.map((r: unknown) => (isObj(r) ? { ...r, visit: 1, followUp: false } : r))
      : o.history,
  }),
};

/**
 * Reads a saved profile: migrates older versions, then validates every field. Anything unreadable (bad JSON, a
 * missing or wrong field, an unknown or future version) gives a fresh profile seeded with `freshSeed`.
 */
export function parseProfile(
  text: string | null | undefined,
  freshSeed: number,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
): CareerProfile {
  const fresh = (): CareerProfile => newProfile(freshSeed);
  if (!text) return fresh();
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fresh();
  }
  if (!isObj(raw) || !isInt(raw.version)) return fresh();
  let obj = raw;
  for (let v = raw.version; v < PROFILE_VERSION; v++) {
    const m = migrations[v];
    if (!m) return fresh();
    obj = { ...m(obj), version: v + 1 };
  }
  return validProfile(obj) ? { ...obj, name: cleanName(obj.name) } : fresh();
}

function validProfile(o: Record<string, unknown>): o is Record<string, unknown> & CareerProfile {
  return (
    o.version === PROFILE_VERSION &&
    typeof o.name === 'string' &&
    isUint32(o.seed) &&
    isRank(o.rank) &&
    isInt(o.reputation) &&
    o.reputation >= REPUTATION.min &&
    o.reputation <= REPUTATION.max &&
    isInt(o.cash) &&
    o.cash >= 0 &&
    isInt(o.jobsDone) &&
    o.jobsDone >= 0 &&
    Array.isArray(o.history) &&
    o.history.length <= HISTORY_MAX &&
    o.history.every(validRecord) &&
    Array.isArray(o.openBribes) &&
    o.openBribes.every((b) => isObj(b) && isInt(b.job) && b.job >= 1 && isInt(b.amount) && b.amount > 0) &&
    (o.activeJob === null || validActiveJob(o.activeJob)) &&
    (o.followUp === null || (validActiveJob(o.followUp) && (o.followUp as ActiveJob).revisit !== null))
  );
}

function validActiveJob(j: unknown): boolean {
  return (
    isObj(j) &&
    typeof j.site === 'string' &&
    isUint32(j.seed) &&
    DIFFICULTIES.includes(j.difficulty as Difficulty) &&
    isInt(j.pay) &&
    j.pay >= 0 &&
    (j.revisit === null || validRevisit(j.revisit))
  );
}

function validRevisit(r: unknown): boolean {
  return (
    isObj(r) &&
    isInt(r.fromJob) &&
    r.fromJob >= 1 &&
    Array.isArray(r.claims) &&
    r.claims.length >= 1 &&
    r.claims.length < MAX_VISITS &&
    r.claims.every((c) => Array.isArray(c) && c.length > 0 && c.every((id) => typeof id === 'string'))
  );
}

function validRecord(r: unknown): boolean {
  return (
    isObj(r) &&
    isInt(r.no) &&
    r.no >= 1 &&
    typeof r.site === 'string' &&
    isUint32(r.seed) &&
    DIFFICULTIES.includes(r.difficulty as Difficulty) &&
    GRADES.includes(r.grade as Grade) &&
    isInt(r.total) &&
    isInt(r.max) &&
    isInt(r.repDelta) &&
    isInt(r.pay) &&
    isInt(r.bribeKept) &&
    typeof r.bribeDeclined === 'boolean' &&
    Array.isArray(r.audits) &&
    r.audits.every(
      (a) => isObj(a) && isInt(a.fromJob) && isInt(a.amount) && isInt(a.fine) && isInt(a.rep),
    ) &&
    Array.isArray(r.cleared) &&
    r.cleared.every(isInt) &&
    isRank(r.rankBefore) &&
    isRank(r.rankAfter) &&
    isInt(r.cashDelta) &&
    typeof r.noShow === 'boolean' &&
    isInt(r.visit) &&
    r.visit >= 1 &&
    r.visit <= MAX_VISITS &&
    typeof r.followUp === 'boolean'
  );
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => Number.isSafeInteger(v);
const isUint32 = (v: unknown): v is number => isInt(v) && v >= 0 && v <= 0xffffffff;
const isRank = (v: unknown): v is Rank => RANKS.includes(v as Rank);
