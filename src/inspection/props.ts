// Pure, typed fixture state. Level data gives loose `props`; this module fills in compliant defaults,
// validates the overrides, and returns a discriminated union the tools and mesh factories can switch on.
// M5's seeded defects arrive as extra overrides on top of the level's props.
import type { FixtureKind, InspectableDef } from '../world/levelTypes';

export type PropValue = number | string | boolean;
export type PropOverrides = Readonly<Record<string, PropValue>>;

export type Wiring = 'ok' | 'reversed' | 'open-ground';
export type Trap = 'p' | 's';
export type Vent = 'ok' | 'none' | 'aav-inaccessible';
export type DishwasherDrain = 'none' | 'high-loop' | 'air-gap' | 'no-loop';
export type Supplies = 'ok' | 'reversed';

export interface OutletProps {
  wiring: Wiring;
  /** The receptacle is GFCI protected (a GFCI device or an upstream GFCI). */
  gfci: boolean;
  coverPlate: boolean;
  /**
   * How far the receptacle has been slid along its wall from its drawn position, in inches, toward the right of
   * someone facing it. Seeded spacing defects move it; `placement.ts` applies it.
   */
  shiftIn: number;
}

export interface SwitchProps {
  coverPlate: boolean;
}

export interface JunctionBoxProps {
  /** A blank cover is screwed on over the splices. */
  cover: boolean;
}

export interface PanelProps {
  /** The circuit directory is filled in. */
  labeled: boolean;
  /** Two conductors under one breaker terminal. */
  doubleTap: boolean;
  /** A 14 AWG branch circuit sits on a 20 A breaker. */
  undersizedWire: boolean;
}

export interface SinkProps {
  trap: Trap;
  /** Fall of the trap arm toward the wall drain, in inches per foot. Negative means it runs uphill. */
  drainSlopeInPerFt: number;
  vent: Vent;
  cleanout: boolean;
  /** 'none' means no dishwasher is connected to this sink. */
  dishwasher: DishwasherDrain;
  supplies: Supplies;
}

export type ToiletProps = Record<string, never>;

export interface WaterHeaterProps {
  /** Height of the TPR discharge pipe's end above the floor, in inches. */
  tprEndHeightIn: number;
  tprEndThreaded: boolean;
}

export interface FixturePropsMap {
  outlet: OutletProps;
  switch: SwitchProps;
  'junction-box': JunctionBoxProps;
  panel: PanelProps;
  sink: SinkProps;
  toilet: ToiletProps;
  'water-heater': WaterHeaterProps;
}

export type FixtureState = { [K in FixtureKind]: { kind: K; props: FixturePropsMap[K] } }[FixtureKind];

/** Compliant defaults: an item with no props and no defects passes inspection. */
export const PROP_DEFAULTS: { readonly [K in FixtureKind]: Readonly<FixturePropsMap[K]> } = {
  outlet: { wiring: 'ok', gfci: false, coverPlate: true, shiftIn: 0 },
  switch: { coverPlate: true },
  'junction-box': { cover: true },
  panel: { labeled: true, doubleTap: false, undersizedWire: false },
  sink: { trap: 'p', drainSlopeInPerFt: 0.25, vent: 'ok', cleanout: true, dishwasher: 'none', supplies: 'ok' },
  toilet: {},
  'water-heater': { tprEndHeightIn: 4, tprEndThreaded: false },
};

/** Allowed values for the string-valued props. */
const PROP_ENUMS: Partial<Record<FixtureKind, Record<string, readonly string[]>>> = {
  outlet: { wiring: ['ok', 'reversed', 'open-ground'] },
  sink: {
    trap: ['p', 's'],
    vent: ['ok', 'none', 'aav-inaccessible'],
    dishwasher: ['none', 'high-loop', 'air-gap', 'no-loop'],
    supplies: ['ok', 'reversed'],
  },
};

/**
 * The item's full state: defaults, then the level's `props`, then `overrides` (M5's defects). Throws on an
 * unknown prop, a value of the wrong type, a non-finite number, or a string outside the prop's allowed values.
 */
export function resolveFixture(def: InspectableDef, overrides: PropOverrides = {}): FixtureState {
  const kind = def.fixture;
  const defaults: Readonly<Record<string, PropValue>> = PROP_DEFAULTS[kind];
  const enums = PROP_ENUMS[kind] ?? {};
  const props: Record<string, PropValue> = { ...defaults };
  for (const [key, value] of [...Object.entries(def.props ?? {}), ...Object.entries(overrides)]) {
    const fallback = defaults[key];
    if (fallback === undefined) throw new Error(`${def.id}: unknown prop "${key}" for ${kind}`);
    if (typeof value !== typeof fallback) {
      throw new Error(`${def.id}: prop "${key}" must be a ${typeof fallback}, got ${typeof value}`);
    }
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`${def.id}: prop "${key}" is not finite`);
    const allowed = enums[key];
    if (allowed && !allowed.includes(value as string)) {
      throw new Error(`${def.id}: prop "${key}" must be one of ${allowed.join(', ')}, got "${String(value)}"`);
    }
    props[key] = value;
  }
  return { kind, props } as FixtureState;
}
