import { describe, expect, it } from 'vitest';
import {
  HISTORY_MAX,
  MIGRATIONS,
  PROFILE_VERSION,
  RANK_INFO,
  RANKS,
  REPUTATION,
  cleanName,
  newProfile,
  parseProfile,
  serialize,
  type CareerProfile,
} from '../src/career/profile';
import { OFFER_COUNT, RANK_DIFFICULTIES, SITE_RANK, findOffer, nextJobs, sitesFor, type JobOffer } from '../src/career/jobs';
import {
  AUDIT,
  DECLINE_REP,
  DEMOTE_MARGIN,
  GRADE_PAY,
  GRADE_REP,
  applyResult,
  auditFinds,
  describeRecord,
  forfeitJob,
  gradeRep,
  isActiveJob,
  nextRank,
  rankFor,
  startFollowUp,
  startJob,
} from '../src/career/progress';
import { MAX_VISITS, followUpPay } from '../src/career/reinspect';
import { SITE_IDS } from '../src/data/levels';
import type { Grade } from '../src/scoring/scoring';

const job = (over: Partial<JobOffer> = {}): JobOffer => ({ site: 'elm-street', seed: 1, difficulty: 'normal', pay: 400, ...over });
const score = (grade: Grade) => ({ grade, total: 0, max: 100 });

/** A profile after one kept envelope and a few more jobs. */
function playedProfile(): CareerProfile {
  let p = newProfile(42, 'Pat');
  p = applyResult(p, job({ seed: 11 }), score('A'), { amount: 300, accepted: true });
  p = applyResult(p, job({ seed: 12 }), score('B'), { amount: 200, accepted: false });
  return p;
}

describe('career profile', () => {
  it('starts as a trainee with no money or history', () => {
    const p = newProfile(5);
    expect(p).toMatchObject({ version: PROFILE_VERSION, rank: 'trainee', reputation: REPUTATION.start, cash: 0, jobsDone: 0 });
    expect(p.history).toEqual([]);
    expect(p.openBribes).toEqual([]);
  });

  it('round-trips through serialize / parseProfile', () => {
    const p = playedProfile();
    expect(p.history).toHaveLength(2);
    expect(parseProfile(serialize(p), 999)).toEqual(p);
  });

  it('gives a fresh profile for missing or garbage input', () => {
    for (const bad of [null, undefined, '', 'not json', '42', '[]', 'null', '{}', '{"version":"1"}']) {
      expect(parseProfile(bad, 7)).toEqual(newProfile(7));
    }
  });

  it('rejects a profile with any bad field', () => {
    const good = JSON.parse(serialize(playedProfile())) as Record<string, unknown>;
    const breaks: Array<(o: Record<string, unknown>) => void> = [
      (o) => (o.rank = 'mayor'),
      (o) => (o.reputation = REPUTATION.max + 1),
      (o) => (o.reputation = 2.5),
      (o) => (o.cash = -1),
      (o) => (o.jobsDone = 'three'),
      (o) => (o.seed = -4),
      (o) => (o.history = 'lots'),
      (o) => ((o.history as Array<Record<string, unknown>>)[0]!.grade = 'A+'),
      (o) => ((o.history as Array<Record<string, unknown>>)[0]!.difficulty = 'nightmare'),
      (o) => (o.openBribes = [{ job: 1, amount: 0 }]),
      (o) => delete o.name,
    ];
    for (const brk of breaks) {
      const o = structuredClone(good);
      brk(o);
      expect(parseProfile(JSON.stringify(o), 3)).toEqual(newProfile(3));
    }
  });

  it('rejects an unknown future version, and an old version with no migration', () => {
    const p = { ...JSON.parse(serialize(playedProfile())), version: PROFILE_VERSION + 1 };
    expect(parseProfile(JSON.stringify(p), 3)).toEqual(newProfile(3));
    const old = { ...p, version: PROFILE_VERSION - 1 };
    expect(parseProfile(JSON.stringify(old), 3, {})).toEqual(newProfile(3));
  });

  it('runs migrations from older versions up to the current one', () => {
    const current = playedProfile();
    // A made-up older format that called cash "money".
    const { cash, ...rest } = JSON.parse(serialize(current)) as Record<string, unknown>;
    const old = { ...rest, money: cash, version: PROFILE_VERSION - 1 };
    const migrations = {
      [PROFILE_VERSION - 1]: ({ money, ...o }: Record<string, unknown>) => ({ ...o, cash: money }),
    };
    expect(parseProfile(JSON.stringify(old), 3, migrations)).toEqual(current);
  });

  it('cleans names', () => {
    expect(cleanName('  Pat   Smith ')).toBe('Pat Smith');
    expect(cleanName('   ')).toBe('New Hire');
    expect(cleanName('x'.repeat(100))).toHaveLength(24);
    expect(parseProfile(serialize({ ...newProfile(1), name: '  Lee  ' }), 2).name).toBe('Lee');
  });
});

describe('job offers', () => {
  it('are deterministic per profile seed and jobs done', () => {
    const p = newProfile(1234);
    expect(nextJobs(p, SITE_IDS)).toEqual(nextJobs({ ...p }, SITE_IDS));
    expect(nextJobs(p, SITE_IDS)).not.toEqual(nextJobs({ ...p, jobsDone: 1 }, SITE_IDS));
    expect(nextJobs(p, SITE_IDS)).not.toEqual(nextJobs(newProfile(1235), SITE_IDS));
  });

  it('are gated by rank: sites and difficulties', () => {
    for (const rank of RANKS) {
      const open = sitesFor(rank, SITE_IDS);
      for (let seed = 1; seed <= 60; seed++) {
        const offers = nextJobs({ ...newProfile(seed), rank }, SITE_IDS);
        expect(offers).toHaveLength(OFFER_COUNT);
        for (const o of offers) {
          expect(open).toContain(o.site);
          expect(RANK_DIFFICULTIES[rank]).toContain(o.difficulty);
          expect(o.pay).toBeGreaterThan(0);
          expect(o.pay % 10).toBe(0);
        }
        // No two offers alike while the rank has enough combinations.
        const keys = new Set(offers.map((o) => `${o.site}/${o.difficulty}`));
        expect(keys.size).toBe(Math.min(OFFER_COUNT, open.length * RANK_DIFFICULTIES[rank].length));
      }
    }
    expect(sitesFor('trainee', SITE_IDS)).toEqual(['elm-street']);
    expect(sitesFor('inspector', SITE_IDS)).toEqual(SITE_IDS);
  });

  it('every site is offered at some rank, and a newly unlocked site shows up first', () => {
    for (const id of SITE_IDS) expect(SITE_RANK[id]).toBeDefined();
    for (let seed = 1; seed <= 20; seed++) {
      expect(nextJobs({ ...newProfile(seed), rank: 'inspector' }, SITE_IDS)[0]!.site).toBe('maple-court');
    }
  });

  it('pay more at higher ranks', () => {
    const avg = (rank: (typeof RANKS)[number]) => {
      let sum = 0;
      for (let seed = 1; seed <= 200; seed++) sum += nextJobs({ ...newProfile(seed), rank }, SITE_IDS).reduce((s, o) => s + o.pay, 0);
      return sum;
    };
    expect(avg('chief')).toBeGreaterThan(avg('senior'));
    expect(avg('senior')).toBeGreaterThan(avg('inspector'));
    expect(avg('inspector')).toBeGreaterThan(avg('trainee'));
  });

  it('findOffer matches a run on the desk, and not once the job is filed', () => {
    const p = newProfile(77);
    const o = nextJobs(p, SITE_IDS)[1]!;
    expect(findOffer(p, SITE_IDS, o)).toEqual(o);
    expect(findOffer(p, SITE_IDS, { ...o, seed: o.seed + 1 })).toBeUndefined();
    const after = applyResult(p, o, score('A'), null);
    expect(findOffer(after, SITE_IDS, o)).toBeUndefined();
  });
});

describe('career progress', () => {
  it('reputation follows the grade, scaled up on harder jobs', () => {
    expect(gradeRep('A', 'normal')).toBe(8);
    expect(gradeRep('A', 'hard')).toBe(12);
    expect(gradeRep('A', 'easy')).toBe(6);
    expect(gradeRep('F', 'hard')).toBe(-10);
    const grades: Grade[] = ['A', 'B', 'C', 'D', 'F'];
    const reps = grades.map((g) => gradeRep(g, 'normal'));
    expect([...reps].sort((a, b) => b - a)).toEqual(reps);
    const p = applyResult(newProfile(1), job(), score('A'), null);
    expect(p.reputation).toBe(REPUTATION.start + 8);
    expect(p.jobsDone).toBe(1);
    expect(p.history[0]).toMatchObject({ no: 1, grade: 'A', repDelta: 8, pay: 400, cashDelta: 400 });
  });

  it('pays the fee by grade', () => {
    for (const g of ['A', 'B', 'C', 'D', 'F'] as Grade[]) {
      expect(applyResult(newProfile(1), job({ pay: 1000 }), score(g), null).cash).toBe(1000 * GRADE_PAY[g]);
    }
  });

  it('is pure', () => {
    const p = newProfile(1);
    const copy = structuredClone(p);
    applyResult(p, job(), score('A'), { amount: 500, accepted: true });
    expect(p).toEqual(copy);
  });

  it('keeps reputation within bounds', () => {
    expect(applyResult({ ...newProfile(1), reputation: 2 }, job(), score('F'), null).reputation).toBe(REPUTATION.min);
    expect(applyResult({ ...newProfile(1), reputation: 99, rank: 'chief' }, job(), score('A'), null).reputation).toBe(REPUTATION.max);
  });

  it('promotes at each threshold and demotes only past the margin', () => {
    expect(rankFor('trainee', 24)).toBe('trainee');
    expect(rankFor('trainee', 25)).toBe('inspector');
    expect(rankFor('trainee', 100)).toBe('chief');
    expect(rankFor('senior', RANK_INFO.senior.minRep - DEMOTE_MARGIN)).toBe('senior');
    expect(rankFor('senior', RANK_INFO.senior.minRep - DEMOTE_MARGIN - 1)).toBe('inspector');
    expect(rankFor('chief', 0)).toBe('trainee');
    expect(nextRank('trainee')).toEqual({ rank: 'inspector', minRep: 25 });
    expect(nextRank('chief')).toBeNull();
  });

  it('records a promotion', () => {
    const p = applyResult({ ...newProfile(1), reputation: 20 }, job(), score('A'), null);
    expect(p.rank).toBe('inspector');
    expect(p.history[0]).toMatchObject({ rankBefore: 'trainee', rankAfter: 'inspector' });
    expect(describeRecord(p.history[0]!).join('\n')).toMatch(/Promoted to Inspector/);
  });

  it('a kept envelope pays now and goes on the books; a declined one earns a little reputation', () => {
    const kept = applyResult(newProfile(1), job({ pay: 400 }), score('A'), { amount: 300, accepted: true });
    expect(kept.cash).toBe(700);
    expect(kept.openBribes).toEqual([{ job: 1, amount: 300 }]);
    expect(kept.history[0]!.bribeKept).toBe(300);
    const declined = applyResult(newProfile(1), job(), score('A'), { amount: 300, accepted: false });
    expect(declined.reputation).toBe(REPUTATION.start + 8 + DECLINE_REP);
    expect(declined.openBribes).toEqual([]);
    expect(declined.history[0]!.bribeDeclined).toBe(true);
  });

  it('audits are deterministic per seed, and find envelopes about AUDIT.chance of the time', () => {
    const b = { job: 3, amount: 400 };
    expect(auditFinds(55, 4, b)).toBe(auditFinds(55, 4, b));
    let hits = 0;
    const n = 4000;
    for (let seed = 1; seed <= n; seed++) if (auditFinds(seed, 4, b)) hits++;
    expect(hits / n).toBeGreaterThan(AUDIT.chance - 0.03);
    expect(hits / n).toBeLessThan(AUDIT.chance + 0.03);
  });

  it('a found envelope costs a fine and a lot of reputation, and can demote', () => {
    const base: CareerProfile = { ...newProfile(1), rank: 'senior', reputation: 60, cash: 2000, jobsDone: 4, openBribes: [{ job: 3, amount: 400 }] };
    const seed = firstSeed((s) => auditFinds(s, 5, base.openBribes[0]!));
    const p = applyResult(base, job({ seed, pay: 500 }), score('A'), null);
    const r = p.history.at(-1)!;
    expect(r.audits).toEqual([{ fromJob: 3, amount: 400, fine: 800, rep: AUDIT.rep }]);
    expect(p.openBribes).toEqual([]);
    expect(p.cash).toBe(2000 + 500 - 800);
    expect(p.reputation).toBe(60 + 8 + AUDIT.rep);
    expect(p.rank).toBe('inspector');
    expect(describeRecord(r).join('\n')).toMatch(/AUDIT.*job #3[\s\S]*Demoted to Inspector/);
  });

  it("a fine can't make cash negative", () => {
    const base: CareerProfile = { ...newProfile(1), cash: 100, jobsDone: 1, openBribes: [{ job: 1, amount: 900 }] };
    const seed = firstSeed((s) => auditFinds(s, 2, base.openBribes[0]!));
    expect(applyResult(base, job({ seed, pay: 0 }), score('A'), null).cash).toBe(0);
  });

  it('an unfound envelope stays open until the audit window closes', () => {
    let p: CareerProfile = { ...newProfile(1), jobsDone: 1, openBribes: [{ job: 1, amount: 300 }] };
    for (let i = 0; i < AUDIT.window; i++) {
      const no = p.jobsDone + 1;
      const seed = firstSeed((s) => !auditFinds(s, no, p.openBribes[0]!));
      p = applyResult(p, job({ seed }), score('B'), null);
      const last = p.history.at(-1)!;
      if (no - 1 >= AUDIT.window) {
        expect(last.cleared).toEqual([1]);
        expect(p.openBribes).toEqual([]);
      } else {
        expect(p.openBribes).toHaveLength(1);
      }
    }
    expect(p.openBribes).toEqual([]);
  });

  it('caps the history', () => {
    let p = newProfile(1);
    for (let i = 0; i < HISTORY_MAX + 5; i++) p = applyResult(p, job({ seed: i + 100 }), score('C'), null);
    expect(p.history).toHaveLength(HISTORY_MAX);
    expect(p.history.at(-1)!.no).toBe(HISTORY_MAX + 5);
    expect(parseProfile(serialize(p), 1)).toEqual(p);
  });

  it('describes a plain job', () => {
    const p = applyResult(newProfile(1), job({ pay: 1200 }), score('B'), null);
    expect(describeRecord(p.history[0]!)).toEqual(['Fee $1,080 · reputation +5']);
  });
});

function firstSeed(ok: (seed: number) => boolean): number {
  for (let s = 1; s < 100_000; s++) if (ok(s)) return s;
  throw new Error('no seed');
}

describe('career forfeits', () => {
  /** A v1 save: no job in progress, no no-show flag on its records. */
  function v1Save(p: CareerProfile): string {
    const { activeJob: _a, followUp: _f, ...rest } = p;
    return JSON.stringify({
      ...rest,
      version: 1,
      history: p.history.map(({ noShow: _n, visit: _v, followUp: _b, ...r }) => r),
    });
  }

  it('migrates a v1 save to the current version unchanged in substance', () => {
    expect(PROFILE_VERSION).toBe(3);
    const p = playedProfile();
    expect(parseProfile(v1Save(p), 3)).toEqual(p);
    expect(parseProfile(v1Save(p), 3, MIGRATIONS).activeJob).toBeNull();
  });

  it('round-trips a job in progress, and rejects a bad one', () => {
    const p = startJob(playedProfile(), job({ seed: 99, pay: 520 }));
    expect(parseProfile(serialize(p), 3)).toEqual(p);
    for (const bad of [{}, { ...p.activeJob, seed: -1 }, { ...p.activeJob, difficulty: 'brutal' }, { ...p.activeJob, pay: 1.5 }, 'x']) {
      expect(parseProfile(JSON.stringify({ ...p, activeJob: bad }), 3)).toEqual(newProfile(3));
    }
    const noFlag = { ...p, history: p.history.map(({ noShow: _n, ...r }) => r) };
    expect(parseProfile(JSON.stringify(noFlag), 3)).toEqual(newProfile(3));
  });

  it('starts a job only when none is in progress', () => {
    const p = newProfile(1);
    const a = startJob(p, job({ seed: 5 }));
    expect(a.activeJob).toEqual({ site: 'elm-street', seed: 5, difficulty: 'normal', pay: 400, revisit: null });
    expect(p.activeJob).toBeNull();
    expect(startJob(a, job({ seed: 6 }))).toBe(a);
    expect(isActiveJob(a, job({ seed: 5, pay: 1 }))).toBe(true);
    expect(isActiveJob(a, job({ seed: 6 }))).toBe(false);
    expect(isActiveJob(a, job({ seed: 5, difficulty: 'hard' }))).toBe(false);
    expect(isActiveJob(p, job({ seed: 5 }))).toBe(false);
  });

  it('filing a job clears it', () => {
    const a = startJob(newProfile(1), job({ seed: 5 }));
    const done = applyResult(a, a.activeJob!, score('A'), null);
    expect(done.activeJob).toBeNull();
    expect(done.history.at(-1)!.noShow).toBe(false);
  });

  it('files a forfeit as a no-show F with no fee', () => {
    const p = { ...newProfile(1), reputation: 40, rank: 'inspector' as const, cash: 1000 };
    const a = startJob(p, job({ seed: 5, pay: 800 }));
    const f = forfeitJob(a);
    const r = f.history.at(-1)!;
    expect(r).toMatchObject({ no: 1, seed: 5, grade: 'F', pay: 0, noShow: true, bribeKept: 0, bribeDeclined: false });
    expect(f.reputation).toBe(40 + GRADE_REP.F);
    expect(f.cash).toBe(1000);
    expect(f.jobsDone).toBe(1);
    expect(f.activeJob).toBeNull();
    expect(describeRecord(r)[0]).toMatch(/No-show/);
    expect(forfeitJob(f)).toBe(f);
    // The desk moves on: the forfeited job's offers are gone.
    expect(nextJobs(f, SITE_IDS)).not.toEqual(nextJobs(a, SITE_IDS));
  });

  it('still rolls audits on a forfeited job', () => {
    let p = applyResult(newProfile(1), job({ seed: 11 }), score('A'), { amount: 300, accepted: true });
    for (let seed = 100; p.openBribes.length > 0; seed++) p = forfeitJob(startJob(p, job({ seed })));
    expect(p.history.some((r) => r.noShow && (r.audits.length > 0 || r.cleared.length > 0))).toBe(true);
  });
});

describe('re-inspections', () => {
  /** A scored report: FAIL on a defective house, with items `a` and `b` cited correctly and `c` missed. */
  const failed = (verdict: 'pass' | 'fail' = 'fail', correctVerdict: 'pass' | 'fail' = 'fail') => ({
    ...score('B'),
    verdict,
    correctVerdict,
    items: [
      { id: 'a', outcome: 'correct' as const },
      { id: 'b', outcome: 'correct' as const },
      { id: 'c', outcome: 'missed' as const },
    ],
  });

  /** A v2 save: no follow-up, and no visit numbers on records or the job in progress. */
  function v2Save(p: CareerProfile): string {
    const { followUp: _f, ...rest } = p;
    const activeJob = p.activeJob && (({ revisit: _r, ...j }) => j)(p.activeJob);
    return JSON.stringify({
      ...rest,
      activeJob,
      version: 2,
      history: p.history.map(({ visit: _v, followUp: _b, ...r }) => r),
    });
  }

  it('migrates a v2 save', () => {
    const p = startJob(playedProfile(), job({ seed: 77 }));
    expect(parseProfile(v2Save(p), 3)).toEqual(p);
    expect(parseProfile(v2Save(playedProfile()), 3)).toEqual(playedProfile());
  });

  it('books a follow-up after a correct FAIL, with the correct citations as claims', () => {
    const a = startJob(newProfile(1), job({ seed: 5, pay: 450 }));
    const done = applyResult(a, a.activeJob!, failed(), null);
    expect(done.followUp).toEqual({
      site: 'elm-street',
      seed: 5,
      difficulty: 'normal',
      pay: followUpPay(450),
      revisit: { fromJob: 1, claims: [['a', 'b']] },
    });
    expect(done.history.at(-1)).toMatchObject({ visit: 1, followUp: true });
    expect(describeRecord(done.history.at(-1)!).join(' ')).toMatch(/Follow-up visit booked/);
    expect(parseProfile(serialize(done), 3)).toEqual(done);
  });

  it('books nothing after a PASS, a wrong FAIL, a no-show, or a score without items', () => {
    for (const s of [failed('pass'), failed('fail', 'pass'), score('A')]) {
      expect(applyResult(newProfile(1), job(), s, null).followUp).toBeNull();
    }
    expect(forfeitJob(startJob(newProfile(1), job())).followUp).toBeNull();
  });

  it('takes the follow-up as the job in progress, and passes it up for another job', () => {
    const booked = applyResult(newProfile(1), job({ seed: 5 }), failed(), null);
    const taken = startFollowUp(booked);
    expect(taken.activeJob).toEqual(booked.followUp);
    expect(taken.followUp).toBeNull();
    expect(startFollowUp(taken)).toBe(taken);
    expect(startFollowUp(newProfile(1))).toEqual(newProfile(1));
    expect(startJob(booked, job({ seed: 9 })).followUp).toBeNull();
    // The same house on a different visit is a different job.
    expect(isActiveJob(taken, job({ seed: 5 }))).toBe(false);
    expect(isActiveJob(taken, taken.activeJob!)).toBe(true);
  });

  it('chains visits up to the cap and records each visit', () => {
    let p = applyResult(newProfile(1), job({ seed: 5, pay: 1000 }), failed(), null);
    for (let visit = 2; visit <= MAX_VISITS; visit++) {
      p = startFollowUp(p);
      expect(p.activeJob!.revisit!.claims).toHaveLength(visit - 1);
      p = applyResult(p, p.activeJob!, failed(), null);
      const r = p.history.at(-1)!;
      expect(r.visit).toBe(visit);
      expect(describeRecord(r)[0]).toMatch(new RegExp(`visit ${visit}`));
    }
    expect(p.followUp).toBeNull();
    expect(p.history.at(-1)!.followUp).toBe(false);
    expect(p.history.at(-1)!.pay).toBe(Math.round(followUpPay(followUpPay(1000)) * GRADE_PAY.B));
  });

  it('rejects a bad follow-up or revisit', () => {
    const booked = applyResult(newProfile(1), job({ seed: 5 }), failed(), null);
    const f = booked.followUp!;
    for (const bad of [
      { ...f, revisit: null },
      { ...f, revisit: { fromJob: 0, claims: [['a']] } },
      { ...f, revisit: { fromJob: 1, claims: [] } },
      { ...f, revisit: { fromJob: 1, claims: [[]] } },
      { ...f, revisit: { fromJob: 1, claims: Array.from({ length: MAX_VISITS }, () => ['a']) } },
    ]) {
      expect(parseProfile(JSON.stringify({ ...booked, followUp: bad }), 3)).toEqual(newProfile(3));
    }
  });
});
