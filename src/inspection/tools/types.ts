import type { InspectableDef, LevelDef } from '../../world/levelTypes';
import type { FixtureState } from '../props';

/** The inspector's tools (number keys 1–5, used with left-click). */
export const TOOL_IDS = ['tape', 'tester', 'level', 'flashlight', 'moisture'] as const;
export type ToolId = (typeof TOOL_IDS)[number];

export const TOOL_NAMES: Record<ToolId, string> = {
  tape: 'Tape measure',
  tester: 'Outlet tester',
  level: 'Level',
  flashlight: 'Flashlight',
  moisture: 'Moisture meter',
};

/** What a tool reads from: the aimed item's definition and resolved state, plus the level for measurements. */
export interface ToolContext {
  def: InspectableDef;
  state: FixtureState;
  level: LevelDef;
  /** The fixture's door or cover is open (see `inspection/access.ts`); only matters for fixtures that have one. */
  open: boolean;
}

/** A tool's findings on one item. Readings state facts; deciding whether they break code is the player's job. */
export interface Reading {
  tool: ToolId;
  lines: string[];
}

export type ToolResult = { ok: true; reading: Reading } | { ok: false; message: string };

export interface Tool {
  id: ToolId;
  name: string;
  /** Keyboard shortcut, "1"–"5". */
  key: string;
  use(ctx: ToolContext): ToolResult;
}

export const reading = (tool: ToolId, ...lines: string[]): ToolResult => ({ ok: true, reading: { tool, lines } });
export const notApplicable = (message: string): ToolResult => ({ ok: false, message });
