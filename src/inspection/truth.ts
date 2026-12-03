// Pure: which codebook violations an item actually has, judged from its resolved state and the level layout.
// The report is scored against this, so the truth always matches what the tools and the eye can see.
import type { InspectableDef, LevelDef } from '../world/levelTypes';
import type { FixtureState, JoistProps, StudBayProps } from './props';
import { nearestSinkDistance, neighborGaps } from './tools/layout';
import { M_PER_FT, M_PER_IN } from './tools/units';

/** GFCI protection is required within this distance of a sink (UIC 210.8). */
export const GFCI_SINK_RANGE_M = 6 * M_PER_FT;
/** No point along a wall may be farther than this from a receptacle (UIC 210.52). */
export const SPACING_HALF_M = 6 * M_PER_FT;
/**
 * The spacing rule covers general wall receptacles only; counter-height ones (bottom at or above 30") fall under
 * the countertop rules, which v1 doesn't model.
 */
export const COUNTER_HEIGHT_M = 30 * M_PER_IN;
/** The TPR discharge pipe must end within this height of the floor. */
export const TPR_MAX_END_IN = 6;
/** Minimum fall for small horizontal drains, in inches per foot. */
export const MIN_DRAIN_SLOPE = 0.25;

/** Wall studs may be at most this far apart, on center (UIC R602.3). */
export const MAX_STUD_SPACING_IN = 16;
/** A bored hole may take at most this fraction of the stud's depth (UIC R602.6). */
export const MAX_STUD_BORE_FRACTION = 0.6;
/** A notch may take at most this fraction of the stud's depth (UIC R602.6). */
export const MAX_STUD_NOTCH_FRACTION = 0.25;
/** A hole whose edge is closer than this to the stud face needs a nail plate (UIC 300.4). */
export const NAIL_PLATE_EDGE_IN = 1.25;
/** Framing lumber must be at or below this moisture content, percent (UIC R602.1). */
export const MAX_MOISTURE_PCT = 19;
/** Joist notches: at most this fraction of the depth, and never in the middle third of the span (UIC R502.8). */
export const MAX_JOIST_NOTCH_FRACTION = 1 / 6;
/** Joist holes: at most this fraction of the depth (UIC R502.8). */
export const MAX_JOIST_HOLE_FRACTION = 1 / 3;
/** Joist holes: their edge at least this far from the top and bottom edges, in inches (UIC R502.8). */
export const JOIST_HOLE_EDGE_IN = 2;
/**
 * Minimum header depth by opening span (a simplified UIC R602.7 table): the first row whose `maxSpanIn` covers the
 * span applies. Openings wider than the last row need an engineered beam, so any sawn-lumber header fails.
 */
export const HEADER_TABLE: readonly { maxSpanIn: number; minDepthIn: number; lumber: string }[] = [
  { maxSpanIn: 36, minDepthIn: 5.5, lumber: '2x6' },
  { maxSpanIn: 60, minDepthIn: 7.25, lumber: '2x8' },
  { maxSpanIn: 84, minDepthIn: 9.25, lumber: '2x10' },
  { maxSpanIn: 108, minDepthIn: 11.25, lumber: '2x12' },
];

// Readings are rounded for display; a hair of slack keeps "exactly 6 ft" on the compliant side.
const EPS = 1e-6;

/** The minimum header depth for an opening, in inches, or null when the span needs an engineered beam. */
export function minHeaderDepthIn(spanIn: number): number | null {
  return HEADER_TABLE.find((r) => spanIn <= r.maxSpanIn + EPS)?.minDepthIn ?? null;
}

/** Distance from a stud's bored hole to the nearer stud face, in inches (negative if the hole breaks out). */
export function studHoleEdgeIn(p: StudBayProps): number {
  return p.studDepthIn / 2 - Math.abs(p.holeOffsetIn) - p.holeDiaIn / 2;
}

/** The stud's cable hole is close enough to the face that a nail plate is required. */
export function holeNeedsNailPlate(p: StudBayProps): boolean {
  return p.holeDiaIn > 0 && studHoleEdgeIn(p) < NAIL_PLATE_EDGE_IN - EPS;
}

/** Distance from a joist's hole to the nearer of its top and bottom edges, in inches. */
export function joistHoleEdgeIn(p: JoistProps): number {
  return p.depthIn / 2 - Math.abs(p.holeOffsetIn) - p.holeDiaIn / 2;
}

/** True when a point along the joist (inches from the left support) lies strictly inside the middle third. */
export function inMiddleThird(atIn: number, spanIn: number): boolean {
  return atIn > spanIn / 3 + EPS && atIn < (2 * spanIn) / 3 - EPS;
}

const wet = (moisturePct: number): boolean => moisturePct > MAX_MOISTURE_PCT + EPS;

export function violationsOf(level: LevelDef, def: InspectableDef, state: FixtureState): string[] {
  const out: string[] = [];
  switch (state.kind) {
    case 'outlet': {
      const p = state.props;
      if (!p.gfci) {
        const sink = nearestSinkDistance(level, def);
        if (sink !== null && sink <= GFCI_SINK_RANGE_M + EPS) out.push('E-GFCI');
      }
      if (p.wiring === 'reversed') out.push('E-POLARITY');
      if (p.wiring === 'open-ground') out.push('E-OPEN-GROUND');
      if (def.transform.pos.y < COUNTER_HEIGHT_M) {
        const gaps = neighborGaps(level, def);
        const tooFar = (g: { distance: number; to: string }) =>
          g.distance > (g.to === 'corner' ? SPACING_HALF_M : 2 * SPACING_HALF_M) + EPS;
        if (gaps && (tooFar(gaps.left) || tooFar(gaps.right))) out.push('E-SPACING');
      }
      if (!p.coverPlate) out.push('E-COVER-PLATE');
      break;
    }
    case 'switch':
      if (!state.props.connected) out.push('E-SWITCH');
      if (!state.props.coverPlate) out.push('E-COVER-PLATE');
      break;
    case 'junction-box':
      if (!state.props.cover) out.push('E-JBOX-COVER');
      break;
    case 'panel': {
      const p = state.props;
      if (!p.labeled) out.push('E-PANEL-LABEL');
      if (p.doubleTap) out.push('E-DOUBLE-TAP');
      if (p.undersizedWire) out.push('E-WIRE-GAUGE');
      break;
    }
    case 'sink': {
      const p = state.props;
      if (p.trap === 's') out.push('P-S-TRAP');
      if (p.drainSlopeInPerFt < MIN_DRAIN_SLOPE - EPS) out.push('P-DRAIN-SLOPE');
      if (p.vent !== 'ok') out.push('P-NO-VENT');
      if (!p.cleanout) out.push('P-CLEANOUT');
      if (p.dishwasher === 'no-loop') out.push('P-DW-AIRGAP');
      if (p.supplies === 'reversed') out.push('P-SUPPLY-REVERSED');
      break;
    }
    case 'water-heater': {
      const p = state.props;
      if (p.tprEndHeightIn > TPR_MAX_END_IN + EPS || p.tprEndThreaded) out.push('P-TPR-DISCHARGE');
      break;
    }
    case 'toilet':
      break;
    case 'stud-bay': {
      const p = state.props;
      if (p.spacingIn > MAX_STUD_SPACING_IN + EPS) out.push('F-STUD-SPACING');
      if (
        p.holeDiaIn > MAX_STUD_BORE_FRACTION * p.studDepthIn + EPS ||
        p.notchDepthIn > MAX_STUD_NOTCH_FRACTION * p.studDepthIn + EPS
      ) {
        out.push('F-BORE-NOTCH');
      }
      if (!p.nailPlate && holeNeedsNailPlate(p)) out.push('F-NAIL-PLATE');
      if (!p.fireBlock) out.push('F-FIRE-BLOCK');
      if (wet(p.moisturePct)) out.push('F-WET-LUMBER');
      break;
    }
    case 'header': {
      const p = state.props;
      const min = minHeaderDepthIn(p.spanIn);
      if (min === null || p.depthIn < min - EPS) out.push('F-HEADER');
      if (wet(p.moisturePct)) out.push('F-WET-LUMBER');
      break;
    }
    case 'joist': {
      const p = state.props;
      const badNotch =
        p.notchDepthIn > 0 &&
        (p.notchDepthIn > MAX_JOIST_NOTCH_FRACTION * p.depthIn + EPS || inMiddleThird(p.notchAtIn, p.spanIn));
      const badHole =
        p.holeDiaIn > 0 &&
        (p.holeDiaIn > MAX_JOIST_HOLE_FRACTION * p.depthIn + EPS || joistHoleEdgeIn(p) < JOIST_HOLE_EDGE_IN - EPS);
      if (badNotch || badHole) out.push('F-JOIST-CUT');
      if (wet(p.moisturePct)) out.push('F-WET-LUMBER');
      break;
    }
  }
  return out;
}
