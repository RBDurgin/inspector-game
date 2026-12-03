// Pure: which run to play, read from and written to the URL query string, so a refresh or a shared link
// replays the same house.
import { DIFFICULTY_PRESETS, parseDifficulty, presetFor, parseSeed, randomSeed, type Difficulty } from '../scoring/seed';
import { DEFAULT_SITE_ID, SITE_IDS, siteById } from '../data/levels';

/** What the URL pins down about a run: same site, seed, and difficulty, same house. */
export interface Run {
  site: string;
  seed: number;
  difficulty: Difficulty;
}

export interface RunSetup extends Run {
  debug: boolean;
  /** Skip the title screen and go straight to the work order (set by the report's replay / next buttons). */
  skipTitle: boolean;
  /** Career mode: the page opens on the inspector's desk instead of the title. */
  career: boolean;
}

/** The query flag the report's buttons set to skip the title screen. Consumed on load. */
export const SKIP_TITLE_PARAM = 'go';

/** The query flag for career mode. */
export const CAREER_PARAM = 'career';

/** A known site id, or null. */
export function parseSite(text: string | null | undefined, known: readonly string[] = SITE_IDS): string | null {
  return known.find((id) => id === text) ?? null;
}

export function parseRunSetup(search: string, random: () => number = Math.random): RunSetup {
  const p = new URLSearchParams(search);
  return {
    site: parseSite(p.get('site')) ?? DEFAULT_SITE_ID,
    seed: parseSeed(p.get('seed')) ?? randomSeed(random),
    difficulty: parseDifficulty(p.get('difficulty')) ?? 'normal',
    debug: p.get('debug') === '1',
    skipTitle: p.get(SKIP_TITLE_PARAM) === '1',
    career: p.get(CAREER_PARAM) === '1',
  };
}

/**
 * The query string for a run, keeping unrelated params (like `debug`). `skipTitle` adds the one-shot flag;
 * otherwise it's removed, so the URL left in the address bar always shows the title on refresh.
 */
export function runSearch(
  current: string,
  run: Run,
  skipTitle = false,
): string {
  const p = new URLSearchParams(current);
  p.set('site', run.site);
  p.set('seed', String(run.seed));
  p.set('difficulty', run.difficulty);
  if (skipTitle) p.set(SKIP_TITLE_PARAM, '1');
  else p.delete(SKIP_TITLE_PARAM);
  return `?${p.toString()}`;
}

/**
 * The query string for the career desk (`on`) or the title screen (off), keeping unrelated params (like `debug`).
 * The desk drops the whole run; the title drops the seed but keeps the site and difficulty as its preselection.
 */
export function careerSearch(current: string, on: boolean): string {
  const p = new URLSearchParams(current);
  for (const k of on ? ['site', 'seed', 'difficulty', SKIP_TITLE_PARAM] : ['seed', SKIP_TITLE_PARAM]) p.delete(k);
  if (on) p.set(CAREER_PARAM, '1');
  else p.delete(CAREER_PARAM);
  const q = p.toString();
  return q ? `?${q}` : '';
}

export type SeedInput = { ok: true; seed: number } | { ok: false; message: string };

/** Validates the title screen's seed field. */
export function readSeedInput(text: string): SeedInput {
  if (text.trim() === '') return { ok: false, message: 'Enter a seed, or roll a random one.' };
  const seed = parseSeed(text);
  return seed === null
    ? { ok: false, message: 'Seeds are whole numbers from 0 to 4294967295.' }
    : { ok: true, seed };
}

/** The title screen's summary of a preset on a site, e.g. "3–5 defects · clean house 6%". */
export function difficultyDetail(d: Difficulty, siteId: string = DEFAULT_SITE_ID): string {
  const site = siteById(siteId);
  const p = site ? presetFor(site, d) : DIFFICULTY_PRESETS[d];
  const count = p.min === p.max ? `${p.min}` : `${p.min}–${p.max}`;
  return `${count} defects · clean house ${Math.round(p.cleanChance * 100)}%`;
}
