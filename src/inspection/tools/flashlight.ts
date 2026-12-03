import type { DishwasherDrain, Trap, Vent } from '../props';
import { closedMessage, hasAccess } from '../access';
import { TOOL_NAMES, notApplicable, reading, type Tool } from './types';

const TRAP: Record<Trap, string> = {
  p: 'Trap: P-trap with a horizontal arm into the wall',
  s: 'Trap: drops into an S-shaped bend and straight down through the floor',
};
const VENT: Record<Vent, string> = {
  ok: 'Vent: the trap arm ties into a vented wall stub',
  none: 'Vent: no vent connection anywhere on this drain',
  'aav-inaccessible': 'Vent: an air admittance valve, sealed behind a glued-on cabinet back',
};
const DISHWASHER: Record<Exclude<DishwasherDrain, 'none'>, string> = {
  'high-loop': 'Dishwasher drain: loops up to the underside of the counter before the disposal',
  'air-gap': 'Dishwasher drain: routed through an air gap on the counter',
  'no-loop': 'Dishwasher drain: runs along the cabinet floor straight into the disposal',
};

/**
 * Lights dark spaces (under sinks, inside the panel) so hidden defects can be seen, once their door or cover is
 * open. Also a real light in the scene.
 */
export const flashlight: Tool = {
  id: 'flashlight',
  name: TOOL_NAMES.flashlight,
  key: '4',
  use({ state, open }) {
    if (hasAccess(state.kind) && !open) return notApplicable(closedMessage(state.kind));
    switch (state.kind) {
      case 'sink': {
        const p = state.props;
        const lines = [TRAP[p.trap], VENT[p.vent]];
        if (p.dishwasher !== 'none') lines.push(DISHWASHER[p.dishwasher]);
        return reading('flashlight', ...lines);
      }
      case 'panel': {
        const p = state.props;
        return reading(
          'flashlight',
          p.doubleTap
            ? 'Breaker 7: two conductors under one terminal screw'
            : 'Every breaker terminal holds a single conductor',
          p.undersizedWire
            ? 'Breaker 12 (20 A): white NM cable, 14 AWG'
            : 'Cable jackets match their breakers (white 14 AWG on 15 A, yellow 12 AWG on 20 A)',
        );
      }
      case 'junction-box':
        return state.props.cover
          ? notApplicable('The cover is on. Nothing to light up but a steel plate.')
          : reading('flashlight', 'Inside the box: three wire-nutted splices, grounds twisted together');
      case 'water-heater':
        return reading('flashlight', 'Burner compartment: clean, steady blue flame');
      case 'toilet':
        return reading('flashlight', 'Behind the bowl: dust and one mystery sock');
      case 'stud-bay':
        return reading(
          'flashlight',
          state.props.fireBlock
            ? 'Top of the cavities: solid blocking at the top plate and soffit line'
            : 'Top of the cavities: open straight up past the top plate into the soffit',
        );
      case 'header':
      case 'joist':
        return notApplicable("It's open framing in broad daylight. Nothing is hiding from you.");
      default:
        return notApplicable("You'd have to pull the plate to see in there. Look at the plate itself.");
    }
  },
};
