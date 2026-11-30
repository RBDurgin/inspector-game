import { TOOL_NAMES, notApplicable, reading, type Tool } from './types';

/** Pin-type moisture meter: pushes two pins into framing lumber and reads its moisture content. */
export const moistureMeter: Tool = {
  id: 'moisture',
  name: TOOL_NAMES.moisture,
  key: '5',
  use({ state }) {
    switch (state.kind) {
      case 'stud-bay':
        return reading('moisture', `Studs read ${Math.round(state.props.moisturePct)}% moisture content`);
      case 'header':
        return reading('moisture', `Header reads ${Math.round(state.props.moisturePct)}% moisture content`);
      case 'joist':
        return reading('moisture', `Joist reads ${Math.round(state.props.moisturePct)}% moisture content`);
      case 'outlet':
      case 'switch':
      case 'junction-box':
      case 'panel':
        return notApplicable('Sticking metal pins into electrical gear is how inspectors become former inspectors.');
      default:
        return notApplicable('The moisture meter is for framing lumber. Plumbing is supposed to be wet.');
    }
  },
};
