// Pure: which codebook violations an item actually has, judged from its resolved state and the level layout.
// The report is scored against this, so the truth always matches what the tools and the eye can see.
import type { InspectableDef, LevelDef } from '../world/levelTypes';
import type { FixtureState } from './props';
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

// Readings are rounded for display; a hair of slack keeps "exactly 6 ft" on the compliant side.
const EPS = 1e-6;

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
  }
  return out;
}
