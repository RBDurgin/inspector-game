import { FIXTURE_SPECS } from '../../world/fixtures/specs';
import { centerlineToSideWall, nearestSinkDistance, neighborGaps, type Gap } from './layout';
import { TOOL_NAMES, notApplicable, reading, type Tool } from './types';
import { M_PER_IN, formatInches, formatLength } from './units';
import { lumberDepth } from './lumber';
import { joistHoleEdgeIn, studHoleEdgeIn } from '../truth';

const gapLine = (side: string, g: Gap): string =>
  `${side}: ${formatLength(g.distance)} to the ${g.to === 'receptacle' ? 'next receptacle' : 'corner'}`;

/** Distances: receptacle spacing, sink proximity, mounting heights, TPR discharge height, and framing cuts and sizes. */
export const tapeMeasure: Tool = {
  id: 'tape',
  name: TOOL_NAMES.tape,
  key: '1',
  use({ def, state, level }) {
    const { y } = def.transform.pos;
    switch (state.kind) {
      case 'outlet': {
        const lines = [`Height to bottom of plate: ${formatLength(y)}`];
        const sink = nearestSinkDistance(level, def);
        lines.push(sink === null ? 'No sink in this room' : `Nearest sink: ${formatLength(sink)}`);
        const gaps = neighborGaps(level, def);
        if (gaps) lines.push(gapLine('Along the wall, left', gaps.left), gapLine('Along the wall, right', gaps.right));
        return reading('tape', ...lines);
      }
      case 'switch':
        return reading('tape', `Height to center: ${formatLength(y + FIXTURE_SPECS.switch.size.h / 2)}`);
      case 'junction-box':
        return reading('tape', `Height to bottom of box: ${formatLength(y)}`);
      case 'panel':
        return reading('tape', `Top of panel above floor: ${formatLength(y + FIXTURE_SPECS.panel.size.h)}`);
      case 'sink':
        return reading('tape', `Counter height: ${formatLength(FIXTURE_SPECS.sink.size.h)}`);
      case 'toilet': {
        const side = centerlineToSideWall(level, def);
        return side === null
          ? notApplicable('The tape measure has nothing to hook onto here.')
          : reading('tape', `Centerline to nearest side wall: ${formatLength(side)}`);
      }
      case 'water-heater':
        return reading('tape', `TPR discharge pipe ends ${formatLength(state.props.tprEndHeightIn * M_PER_IN)} above the floor`);
      case 'stud-bay': {
        const p = state.props;
        const lines = [`Studs: ${formatInches(p.spacingIn)} on center`, `Stud depth: ${lumberDepth(p.studDepthIn)}`];
        if (p.holeDiaIn > 0) {
          lines.push(
            `Bored hole: ${formatInches(p.holeDiaIn)} across, ${formatInches(studHoleEdgeIn(p))} from the stud face`,
          );
        }
        if (p.notchDepthIn > 0) lines.push(`Notch in the stud face: ${formatInches(p.notchDepthIn)} deep`);
        return reading('tape', ...lines);
      }
      case 'header':
        return reading(
          'tape',
          `Rough opening: ${formatLength(state.props.spanIn * M_PER_IN)} wide`,
          `Header depth: ${lumberDepth(state.props.depthIn)}`,
        );
      case 'joist': {
        const p = state.props;
        const at = (inches: number) => `${formatLength(inches * M_PER_IN)} from the left support`;
        const lines = [`Joist depth: ${lumberDepth(p.depthIn)}`, `Span: ${formatLength(p.spanIn * M_PER_IN)}`];
        if (p.notchDepthIn > 0) {
          lines.push(`Notch in the bottom edge: ${formatInches(p.notchDepthIn)} deep, ${at(p.notchAtIn)}`);
        }
        if (p.holeDiaIn > 0) {
          lines.push(
            `Hole: ${formatInches(p.holeDiaIn)} across, ${formatInches(joistHoleEdgeIn(p))} from the nearest edge, ` +
              at(p.holeAtIn),
          );
        }
        return reading('tape', ...lines);
      }
    }
  },
};
