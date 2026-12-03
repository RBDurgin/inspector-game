// Pure: the contractors' synth "mumbles" (one blip per syllable, like old RPG text) and the moisture meter's pitch.
// The Sfx class only schedules what these return.
import { mulberry32 } from '../scoring/seed';

/** How a character mumbles. */
export interface Voice {
  /** Center pitch, Hz. */
  baseHz: number;
  wave: 'square' | 'sawtooth' | 'triangle';
  /** How far each syllable wanders from the center, in semitones (±). */
  spread: number;
  /** Syllables per second. */
  rate: number;
}

export interface Blip {
  /** Start, in seconds from the line's start. */
  at: number;
  dur: number;
  hz: number;
}

/** The longest a line mumbles for, so a long speech doesn't drone on after you've read it. */
export const MAX_MUMBLE_SEC = 2.4;

/** Syllables in a word, roughly: groups of vowels, at least one per word with a letter or digit in it. */
export function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!w) return 0;
  const groups = w.match(/[aeiouy]+/g)?.length ?? 0;
  // A silent final "e" ("there", "line") isn't a syllable, unless it's the only vowel ("the").
  const silentE = groups > 1 && /[^aeiouy]e$/.test(w) ? 1 : 0;
  return Math.max(1, groups - silentE);
}

/** FNV-1a: the same line always mumbles the same way. */
function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/**
 * The blips for one line: a syllable each, with a slightly longer gap between words and a pause after
 * punctuation. Pitch wanders by `spread` and drifts down over the line, except that a question rises at the end.
 * Deterministic per line and voice, in time order, never overlapping, and cut off at `maxSec`.
 */
export function mumble(text: string, voice: Voice, maxSec = MAX_MUMBLE_SEC): Blip[] {
  const rng = mulberry32(hashText(text));
  const step = 1 / voice.rate;
  const dur = step * 0.7;
  const words = text.split(/\s+/).filter(Boolean);
  const total = words.reduce((a, w) => a + syllables(w), 0);
  const question = /\?["”']?\s*$/.test(text);
  const out: Blip[] = [];
  let t = 0;
  let n = 0;
  for (const word of words) {
    for (let s = syllables(word); s > 0; s--) {
      if (t + dur > maxSec) return out;
      const left = total - n;
      // Declination: about two semitones down by the end; a question climbs over its last two syllables.
      const drift = question && left <= 2 ? (3 - left) * 3 : (-2 * n) / Math.max(1, total - 1);
      const semi = (rng() * 2 - 1) * voice.spread + drift;
      out.push({ at: t, dur, hz: voice.baseHz * 2 ** (semi / 12) });
      t += step;
      n++;
    }
    if (n > 0) t += /[.,!?;:—…]["”']?$/.test(word) ? step * 2.5 : step * 0.35;
  }
  return out;
}

/**
 * The moisture meter's beep pitch: it climbs steadily with the reading, like the real meters that whine higher as
 * the wood gets wetter. No jump at the code limit, so the sound never does the inspector's job.
 */
export function moistureHz(pct: number): number {
  const p = Math.min(40, Math.max(5, pct));
  return 600 * 2 ** ((p - 5) / 15);
}
