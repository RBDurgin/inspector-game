import { TOOL_NAMES, notApplicable, reading, type Tool } from './types';

const LIGHTS = { ok: 'CORRECT', reversed: 'HOT/NEU REVERSE', 'open-ground': 'OPEN GROUND' } as const;

/** Plug-in receptacle tester with a GFCI test button: wiring faults and GFCI protection. */
export const outletTester: Tool = {
  id: 'tester',
  name: TOOL_NAMES.tester,
  key: '2',
  use({ state }) {
    switch (state.kind) {
      case 'outlet': {
        const { wiring, gfci } = state.props;
        const test =
          wiring === 'open-ground'
            ? 'GFCI test: no trip (the tester needs a ground to run the test)'
            : gfci
              ? 'GFCI test: trips, and resets fine'
              : 'GFCI test: nothing trips';
        return reading('tester', `Tester lights: ${LIGHTS[wiring]}`, test);
      }
      case 'switch':
        return notApplicable("The outlet tester doesn't plug into a light switch.");
      case 'junction-box':
        return notApplicable('There is no receptacle on a junction box to plug into.');
      case 'panel':
        return notApplicable('Jabbing the panel with a plug tester is not a recognized test method.');
      default:
        return notApplicable("It's a plug tester, not a dowsing rod.");
    }
  },
};
