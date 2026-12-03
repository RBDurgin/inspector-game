// Pure: the work order shown before an inspection. Flavor text comes from the level's `briefing`; the room-by-room
// item counts are derived from the inspectables, so they can't drift from the level.
import { FIXTURE_TRADE, TRADES, type Trade } from '../data/codebook';
import type { LevelDef } from '../world/levelTypes';
import { POINTS } from '../scoring/scoring';
import type { Difficulty } from '../scoring/seed';
import { roomOf } from './tools/layout';

export interface BriefingRoom {
  name: string;
  counts: Record<Trade, number>;
}

export interface Briefing {
  address: string;
  permit: string;
  contractor: string;
  scope: string;
  contractorNote: string;
  /** The site's trades, in codebook order: the columns of the room table. */
  trades: readonly Trade[];
  /** Rooms with at least one item to inspect, in level order. */
  rooms: BriefingRoom[];
  total: number;
  seed: number;
  difficulty: Difficulty;
  /** How the report is scored, one rule per line. */
  scoring: string[];
  /** 1 for a first inspection, 2+ for a re-inspection. */
  visit: number;
  /** On a re-inspection: the items the contractor claims to have fixed since the last visit. */
  recheck: string[];
}

/** What a follow-up visit adds to the work order. */
export interface BriefingVisit {
  visit: number;
  recheck: readonly string[];
}

const signed = (n: number): string => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

export function scoringRules(): string[] {
  return [
    `${signed(POINTS.correct)} for each defect cited correctly`,
    `${signed(POINTS.wrongCite)} for flagging a real defect under the wrong violation`,
    `${signed(POINTS.falseFlag)} for citing compliant work`,
    `${signed(POINTS.missed)} for each defect you miss`,
    `${signed(POINTS.verdictCorrect)} / ${signed(POINTS.verdictWrong)} for the right / wrong PASS or FAIL verdict`,
  ];
}

/** Throws if an inspectable isn't inside any room (a level data bug). */
export function buildBriefing(
  level: LevelDef,
  seed: number,
  difficulty: Difficulty,
  visit: BriefingVisit = { visit: 1, recheck: [] },
): Briefing {
  const zero = (): Record<Trade, number> => ({ framing: 0, electrical: 0, plumbing: 0 });
  const counts = new Map(level.rooms.map((r) => [r.id, zero()]));
  for (const def of level.inspectables) {
    const room = roomOf(level, def);
    if (!room) throw new Error(`${def.id} is not inside a room`);
    counts.get(room.id)![FIXTURE_TRADE[def.fixture]]++;
  }
  const rooms = level.rooms
    .map((r) => ({ name: r.name, counts: counts.get(r.id)! }))
    .filter((r) => TRADES.some((t) => r.counts[t] > 0));
  return {
    address: level.name,
    ...level.briefing,
    trades: level.trades,
    rooms,
    total: level.inspectables.length,
    seed,
    difficulty,
    scoring: scoringRules(),
    visit: visit.visit,
    recheck: [...visit.recheck],
  };
}
