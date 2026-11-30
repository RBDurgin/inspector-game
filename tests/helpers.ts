import type { BriefingDef, LevelDef } from '../src/world/levelTypes';

/** Placeholder work order for the tiny test levels. */
export const TEST_BRIEFING: BriefingDef = { permit: 'T-1', contractor: 'Test Co.', scope: 'Test.', contractorNote: 'Test.' };

/** The work order and site-card fields every test level needs. */
export const TEST_SITE = {
  briefing: TEST_BRIEFING,
  blurb: 'Test.',
  trades: ['electrical', 'plumbing'],
} as const satisfies Pick<LevelDef, 'briefing' | 'blurb' | 'trades'>;
