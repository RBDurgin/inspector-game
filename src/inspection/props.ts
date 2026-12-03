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
export type SwitchLoad = 'light' | 'disposal';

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
  /** What it runs: its room's ceiling light (see `switches.ts`), or a disposal under the sink. */
  load: SwitchLoad;
  /** Wired to its load. A disconnected light switch flips without the light changing. */
  connected: boolean;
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

/** Every framing member carries a moisture content the moisture meter reads. */
interface Lumber {
  /** Moisture content, percent. */
  moisturePct: number;
}

/**
 * A 4 ft run of open wall framing: studs at `spacingIn` on center between a bottom plate and a top plate, with the
 * cable run bored through them. Size props (`studDepthIn`) set the fixture's footprint, so defects never change them.
 */
export interface StudBayProps extends Lumber {
  /** Stud spacing, center to center, in inches. */
  spacingIn: number;
  /** Stud depth (the wall's thickness): 3.5 for a 2x4, 5.5 for a 2x6. Size prop. */
  studDepthIn: number;
  /** Diameter of the cable hole bored through each stud, in inches; 0 means nothing runs through. */
  holeDiaIn: number;
  /** How far the hole's center sits off the stud's centerline, toward the room-side face (+) or the back (−), in inches. */
  holeOffsetIn: number;
  /** Depth of a notch cut into the stud's room-side face, in inches; 0 means none. */
  notchDepthIn: number;
  /** Steel nail plates are nailed over the holes, on the face they sit near. */
  nailPlate: boolean;
  /** Blocking fills the cavities at the top plate / soffit line. */
  fireBlock: boolean;
}

/** A built-up header over a door or window opening. `spanIn` is a size prop. */
export interface HeaderProps extends Lumber {
  /** Width of the rough opening the header spans, in inches. Size prop. */
  spanIn: number;
  /** Actual depth of the header lumber, in inches (2x6 = 5.5, 2x8 = 7.25, 2x10 = 9.25, 2x12 = 11.25). */
  depthIn: number;
}

/** One floor joist between two supports. `spanIn` and `depthIn` are size props. */
export interface JoistProps extends Lumber {
  /** Clear span between supports, in inches. Size prop. */
  spanIn: number;
  /** Actual depth, in inches (2x8 = 7.25, 2x10 = 9.25, 2x12 = 11.25). Size prop. */
  depthIn: number;
  /** Depth of a notch cut into the bottom edge, in inches; 0 means none. */
  notchDepthIn: number;
  /** Where the notch's center is, measured from the left support, in inches. */
  notchAtIn: number;
  /** Diameter of a hole bored through the joist, in inches; 0 means none. */
  holeDiaIn: number;
  /** How far the hole's center sits below (+) or above (−) the joist's centerline, in inches. */
  holeOffsetIn: number;
  /** Where the hole's center is, measured from the left support, in inches. */
  holeAtIn: number;
}

export interface FixturePropsMap {
  outlet: OutletProps;
  switch: SwitchProps;
  'junction-box': JunctionBoxProps;
  panel: PanelProps;
  sink: SinkProps;
  toilet: ToiletProps;
  'water-heater': WaterHeaterProps;
  'stud-bay': StudBayProps;
  header: HeaderProps;
  joist: JoistProps;
}

export type FixtureState = { [K in FixtureKind]: { kind: K; props: FixturePropsMap[K] } }[FixtureKind];

/** Compliant defaults: an item with no props and no defects passes inspection. */
export const PROP_DEFAULTS: { readonly [K in FixtureKind]: Readonly<FixturePropsMap[K]> } = {
  outlet: { wiring: 'ok', gfci: false, coverPlate: true, shiftIn: 0 },
  switch: { coverPlate: true, load: 'light', connected: true },
  'junction-box': { cover: true },
  panel: { labeled: true, doubleTap: false, undersizedWire: false },
  sink: { trap: 'p', drainSlopeInPerFt: 0.25, vent: 'ok', cleanout: true, dishwasher: 'none', supplies: 'ok' },
  toilet: {},
  'water-heater': { tprEndHeightIn: 4, tprEndThreaded: false },
  'stud-bay': {
    moisturePct: 12,
    spacingIn: 16,
    studDepthIn: 3.5,
    holeDiaIn: 1,
    holeOffsetIn: 0,
    notchDepthIn: 0,
    nailPlate: false,
    fireBlock: true,
  },
  header: { moisturePct: 12, spanIn: 36, depthIn: 5.5 },
  joist: {
    moisturePct: 12,
    spanIn: 144,
    depthIn: 9.25,
    notchDepthIn: 0,
    notchAtIn: 0,
    holeDiaIn: 0,
    holeOffsetIn: 0,
    holeAtIn: 0,
  },
};

/**
 * Props that set a fixture's size or layout. The hitbox and colliders are computed from the level's base props, so
 * candidate defects must never override these (a test checks every site).
 */
export const SIZE_PROPS: { readonly [K in FixtureKind]?: readonly (keyof FixturePropsMap[K])[] } = {
  'stud-bay': ['studDepthIn'],
  header: ['spanIn'],
  joist: ['spanIn', 'depthIn'],
};

/** Allowed values for the string-valued props. */
const PROP_ENUMS: Partial<Record<FixtureKind, Record<string, readonly string[]>>> = {
  outlet: { wiring: ['ok', 'reversed', 'open-ground'] },
  switch: { load: ['light', 'disposal'] },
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
