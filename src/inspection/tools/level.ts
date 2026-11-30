import { TOOL_NAMES, notApplicable, reading, type Tool } from './types';
import { formatInches, roundToSixteenth } from './units';

/** Torpedo level: drain slope in inches per foot, read to the nearest 1/16". */
export const level: Tool = {
  id: 'level',
  name: TOOL_NAMES.level,
  key: '3',
  use({ state }) {
    switch (state.kind) {
      case 'sink': {
        const s = roundToSixteenth(state.props.drainSlopeInPerFt);
        if (s === 0) return reading('level', 'Trap arm: dead level (0" per ft)');
        const dir = s > 0 ? 'falls' : 'rises';
        return reading('level', `Trap arm ${dir} ${formatInches(s)} per ft toward the wall drain`);
      }
      case 'toilet':
        return reading('level', 'Bowl rim: level side to side');
      case 'water-heater':
        return reading('level', 'Tank: plumb');
      case 'panel':
        return reading('level', 'Panel cover: plumb');
      case 'stud-bay':
        return reading('level', 'Studs: plumb');
      case 'header':
        return reading('level', 'Header: level');
      case 'joist':
        return reading('level', 'Joist: level end to end');
      default:
        return notApplicable('A level on a wall plate? Nothing here can slope.');
    }
  },
};
