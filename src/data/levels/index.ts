// The site registry: every playable job site, plus the ones the title screen teases as coming soon.
import type { LevelDef } from '../../world/levelTypes';
import { elmStreet } from './elm-street';

export const SITES: readonly LevelDef[] = [elmStreet];

export const DEFAULT_SITE_ID = elmStreet.id;

export const SITE_IDS: readonly string[] = SITES.map((s) => s.id);

/** A site shown on the title screen but not playable yet. */
export interface UpcomingSite {
  id: string;
  name: string;
  blurb: string;
}

export const UPCOMING_SITES: readonly UpcomingSite[] = [
  { id: 'maple-court', name: 'Maple Court', blurb: 'New build at rough-in: open stud walls, framing, and pipes.' },
];

/** The playable site with this id, or undefined. */
export function siteById(id: string): LevelDef | undefined {
  return SITES.find((s) => s.id === id);
}
