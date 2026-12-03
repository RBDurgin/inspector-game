// Pure: light switches the inspector can flip (F). A light switch runs the ceiling light of the room it faces into;
// one that isn't connected properly clicks but the light stays as it is, which is how the inspector finds it.
import type { InspectableDef, LevelDef } from '../world/levelTypes';
import type { FixtureState } from './props';
import { roomOf } from './tools/layout';

export const SWITCH_KEY = 'F';

/** The room whose ceiling light this switch runs, or null when it runs something else (a disposal) or nothing. */
export function switchedRoom(level: LevelDef, def: InspectableDef, state: FixtureState): string | null {
  if (state.kind !== 'switch' || state.props.load !== 'light') return null;
  return roomOf(level, def)?.id ?? null;
}

/** The HUD hint for a switch ("F Flip switch"), or null for anything else. */
export function switchPrompt(state: FixtureState): { key: string; verb: string } | null {
  return state.kind === 'switch' ? { key: SWITCH_KEY, verb: 'Flip switch' } : null;
}

export interface SwitchDef {
  id: string;
  /** The room light it runs (see `switchedRoom`); null for a switch with another load. */
  room: string | null;
  /** Wired to its load. A switch that isn't flips with no effect. */
  connected: boolean;
}

/** What one flip did. */
export interface FlipResult {
  /** The toggle's position after the flip. */
  up: boolean;
  /** The switch's room light, on or off after the flip; null when the switch runs no light. */
  lightOn: boolean | null;
  /** The flip changed its load (the light went on or off, or the disposal ran). */
  worked: boolean;
}

/**
 * Every switch's toggle position and every switched room's light, for one run. Everything starts on: toggles up,
 * lights lit. A disconnected switch's light is fed some other way, so it stays lit whatever the toggle says.
 */
export class SwitchBoard {
  private readonly defs = new Map<string, SwitchDef>();
  private readonly down = new Set<string>();
  private readonly dark = new Set<string>();
  private readonly flipped = new Set<string>();

  constructor(switches: readonly SwitchDef[]) {
    for (const s of switches) this.defs.set(s.id, s);
  }

  has(id: string): boolean {
    return this.defs.has(id);
  }

  flip(id: string): FlipResult {
    const def = this.defs.get(id);
    if (!def) throw new Error(`no switch "${id}"`);
    this.flipped.add(id);
    const up = this.down.has(id);
    if (up) this.down.delete(id);
    else this.down.add(id);
    if (def.room === null) return { up, lightOn: null, worked: def.connected };
    if (def.connected) {
      if (up) this.dark.delete(def.room);
      else this.dark.add(def.room);
    }
    return { up, lightOn: this.isLit(def.room), worked: def.connected };
  }

  isUp(id: string): boolean {
    return !this.down.has(id);
  }

  isLit(room: string): boolean {
    return !this.dark.has(room);
  }

  /** The inspector has flipped this switch at least once this run. */
  wasFlipped(id: string): boolean {
    return this.flipped.has(id);
  }
}
