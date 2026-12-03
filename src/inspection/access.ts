// Pure: which fixtures have a door or cover the inspector can open (F), and which ones are open right now.
// The flashlight can't see what's behind a closed one (see `tools/flashlight.ts`).
import type { FixtureKind } from '../world/levelTypes';

export interface AccessDef {
  /** What opens, for the prompt and messages: "cabinet", "panel door", "burner cover". */
  noun: string;
  openVerb: string;
  closeVerb: string;
  /** How it reads once open: "open" for a door, "off" for a cover. */
  openWord: string;
}

export const ACCESS_KEY = 'F';

export const ACCESS: Partial<Readonly<Record<FixtureKind, AccessDef>>> = {
  sink: { noun: 'cabinet', openVerb: 'Open', closeVerb: 'Close', openWord: 'open' },
  panel: { noun: 'panel door', openVerb: 'Open', closeVerb: 'Close', openWord: 'open' },
  'water-heater': { noun: 'burner cover', openVerb: 'Remove', closeVerb: 'Replace', openWord: 'off' },
};

export function hasAccess(kind: FixtureKind): boolean {
  return ACCESS[kind] !== undefined;
}

/** The HUD hint for an access fixture ("F Open cabinet"), or null when the fixture has none. */
export function accessPrompt(kind: FixtureKind, open: boolean): { key: string; verb: string } | null {
  const a = ACCESS[kind];
  if (!a) return null;
  return { key: ACCESS_KEY, verb: `${open ? a.closeVerb : a.openVerb} ${a.noun}` };
}

/** The flashlight's refusal while the access is shut. */
export function closedMessage(kind: FixtureKind): string {
  const a = ACCESS[kind];
  if (!a) return '';
  return `${a.openVerb} the ${a.noun} first (${ACCESS_KEY}).`;
}

/** The items whose access is open this run. */
export class AccessLog {
  private readonly open = new Set<string>();

  /** Opens a closed item or closes an open one; returns whether it's open now. */
  toggle(id: string): boolean {
    if (this.open.delete(id)) return false;
    this.open.add(id);
    return true;
  }

  isOpen(id: string): boolean {
    return this.open.has(id);
  }

  clear(): void {
    this.open.clear();
  }
}
