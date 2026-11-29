// Pure: which run to play, read from and written to the URL query string, so a refresh or a shared link
// replays the same house.
import { DIFFICULTY_PRESETS, parseDifficulty, parseSeed, randomSeed, type Difficulty } from '../scoring/seed';

export interface RunSetup {
  seed: number;
  difficulty: Difficulty;
  debug: boolean;
  /** Skip the title screen and go straight to the work order (set by the report's replay / next buttons). */
  skipTitle: boolean;
}

/** The query flag the report's buttons set to skip the title screen. Consumed on load. */
export const SKIP_TITLE_PARAM = 'go';

export function parseRunSetup(search: string, random: () => number = Math.random): RunSetup {
  const p = new URLSearchParams(search);
  return {
    seed: parseSeed(p.get('seed')) ?? randomSeed(random),
    difficulty: parseDifficulty(p.get('difficulty')) ?? 'normal',
    debug: p.get('debug') === '1',
    skipTitle: p.get(SKIP_TITLE_PARAM) === '1',
  };
}

/**
 * The query string for a run, keeping unrelated params (like `debug`). `skipTitle` adds the one-shot flag;
 * otherwise it's removed, so the URL left in the address bar always shows the title on refresh.
 */
export function runSearch(
  current: string,
  run: { seed: number; difficulty: Difficulty },
  skipTitle = false,
): string {
  const p = new URLSearchParams(current);
  p.set('seed', String(run.seed));
  p.set('difficulty', run.difficulty);
  if (skipTitle) p.set(SKIP_TITLE_PARAM, '1');
  else p.delete(SKIP_TITLE_PARAM);
  return `?${p.toString()}`;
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

/** The title screen's summary of a preset, e.g. "3–5 defects · clean house 6%". */
export function difficultyDetail(d: Difficulty): string {
  const p = DIFFICULTY_PRESETS[d];
  const count = p.min === p.max ? `${p.min}` : `${p.min}–${p.max}`;
  return `${count} defects · clean house ${Math.round(p.cleanChance * 100)}%`;
}
