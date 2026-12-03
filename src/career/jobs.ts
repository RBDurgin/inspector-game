// Pure: the job offers on the inspector's desk. Seeded by the profile, so a reload shows the same desk, and gated
// by rank: better ranks see more sites, harder houses, and bigger fees.
import { mulberry32, randomSeed, streamSeed, type Difficulty } from '../scoring/seed';
import type { Run } from '../core/runSetup';
import { RANK_INFO, RANKS, type CareerProfile, type Rank } from './profile';

export interface JobOffer extends Run {
  /** The inspection fee for a top grade, in dollars. */
  pay: number;
}

export const OFFER_COUNT = 3;

/** The lowest rank that gets jobs at each site. Sites not listed are open to everyone. */
export const SITE_RANK: Readonly<Record<string, Rank>> = {
  'elm-street': 'trainee',
  'maple-court': 'inspector',
};

/** The difficulties offered at each rank. */
export const RANK_DIFFICULTIES: Record<Rank, readonly Difficulty[]> = {
  trainee: ['easy', 'normal'],
  inspector: ['easy', 'normal', 'hard'],
  senior: ['normal', 'hard'],
  chief: ['normal', 'hard'],
};

export const BASE_PAY: Record<Difficulty, number> = { easy: 300, normal: 450, hard: 650 };

/** A bigger, newer build pays more. */
export const SITE_PAY: Readonly<Record<string, number>> = { 'maple-court': 1.15 };

const OFFER_SALT = 0x0ff3;

export function rankAtLeast(rank: Rank, min: Rank): boolean {
  return RANKS.indexOf(rank) >= RANKS.indexOf(min);
}

/** The sites (from `siteIds`, in order) this rank gets jobs at. */
export function sitesFor(rank: Rank, siteIds: readonly string[]): string[] {
  return siteIds.filter((id) => rankAtLeast(rank, SITE_RANK[id] ?? 'trainee'));
}

/** The seed for the desk after `jobsDone` jobs. */
export function offerSeed(profile: CareerProfile): number {
  return streamSeed(streamSeed(profile.seed, OFFER_SALT), profile.jobsDone);
}

/**
 * The jobs on the desk: `OFFER_COUNT` offers at the profile's rank. Same profile seed, rank, and jobs done, same
 * offers. When the rank allows more than one site, the first offer is at the newest unlocked site and the rest are
 * picked at random; each offer's difficulty is picked from the rank's list, with no two offers alike.
 */
export function nextJobs(
  profile: CareerProfile,
  siteIds: readonly string[],
  seed: number = offerSeed(profile),
): JobOffer[] {
  const rng = mulberry32(seed);
  const sites = sitesFor(profile.rank, siteIds);
  if (sites.length === 0) throw new Error('no sites open at this rank');
  const diffs = RANK_DIFFICULTIES[profile.rank];
  const offers: JobOffer[] = [];
  for (let i = 0; i < OFFER_COUNT; i++) {
    let site = i === 0 && sites.length > 1 ? sites[sites.length - 1]! : sites[Math.floor(rng() * sites.length)]!;
    let difficulty = diffs[Math.floor(rng() * diffs.length)]!;
    // Avoid two identical site + difficulty pairs while another combination is still free.
    if (offers.length < sites.length * diffs.length) {
      while (offers.some((o) => o.site === site && o.difficulty === difficulty)) {
        const k = Math.floor(rng() * sites.length * diffs.length);
        site = sites[k % sites.length]!;
        difficulty = diffs[Math.floor(k / sites.length)]!;
      }
    }
    const jobSeed = randomSeed(rng);
    const jitter = 0.9 + 0.2 * rng();
    const pay = Math.round((BASE_PAY[difficulty] * (SITE_PAY[site] ?? 1) * RANK_INFO[profile.rank].payMult * jitter) / 10) * 10;
    offers.push({ site, seed: jobSeed, difficulty, pay });
  }
  return offers;
}

/** The offer on the desk matching this run, if any (a finished job is no longer offered). */
export function findOffer(profile: CareerProfile, siteIds: readonly string[], run: Run): JobOffer | undefined {
  return nextJobs(profile, siteIds).find(
    (o) => o.site === run.site && o.seed === run.seed && o.difficulty === run.difficulty,
  );
}
