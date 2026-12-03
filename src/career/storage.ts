// The career's only impure piece: the profile in localStorage. Storage can be missing or throw (private windows,
// blocked storage); the career then still works for this page, it just isn't remembered.
import { randomSeed } from '../scoring/seed';
import { parseProfile, serialize, type CareerProfile } from './profile';

export const PROFILE_KEY = 'gc-game.career';

/** The saved profile, or a fresh one if there is none or it can't be read. */
export function loadProfile(): CareerProfile {
  let text: string | null = null;
  try {
    text = window.localStorage.getItem(PROFILE_KEY);
  } catch {
    // ignore
  }
  return parseProfile(text, randomSeed());
}

export function saveProfile(p: CareerProfile): void {
  try {
    window.localStorage.setItem(PROFILE_KEY, serialize(p));
  } catch {
    // ignore
  }
}

export function clearProfile(): void {
  try {
    window.localStorage.removeItem(PROFILE_KEY);
  } catch {
    // ignore
  }
}
