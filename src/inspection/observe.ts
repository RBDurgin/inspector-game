// Pure: what the inspector sees by eye, without tools. These lines reveal the codebook's 'visual' defects.
import type { FixtureState, StudBayProps, SwitchProps } from './props';
import { holeNeedsNailPlate } from './truth';
import { ACCESS } from './access';
import { SWITCH_KEY } from './switches';

function cableRun(p: StudBayProps): string {
  if (p.holeDiaIn <= 0) return 'Nothing runs through the studs';
  if (p.nailPlate) return 'Cable runs through bored holes, with steel nail plates on the stud faces';
  return holeNeedsNailPlate(p)
    ? 'Cable runs through holes bored right behind the stud faces, with no nail plates'
    : 'Cable runs through holes bored near the middle of the studs, with no nail plates';
}

function switchTry(p: SwitchProps, flipped: boolean): string {
  if (!flipped) return `Not tried yet: flip it (${SWITCH_KEY}) to check what it runs`;
  if (p.load === 'disposal') return p.connected ? 'Flipped it: the disposal grinds' : 'Flipped it: the disposal stays quiet';
  return p.connected ? 'Flipped it: the ceiling light follows the switch' : "Flipped it: the ceiling light doesn't respond";
}

/**
 * What's seen by eye; `open` adds a note that the fixture's door or cover is open (the flashlight reads inside), and
 * `flipped` says the inspector has tried the switch, so its line says what the switch did.
 */
export function observe(state: FixtureState, open = false, flipped = false): string[] {
  const lines = byEye(state);
  if (state.kind === 'switch') lines.push(switchTry(state.props, flipped));
  const access = ACCESS[state.kind];
  if (open && access) {
    const noun = access.noun.charAt(0).toUpperCase() + access.noun.slice(1);
    lines.push(`${noun} ${access.openWord}: light it up to look inside`);
  }
  return lines;
}

function byEye(state: FixtureState): string[] {
  switch (state.kind) {
    case 'outlet':
    case 'switch':
      return [state.props.coverPlate ? 'Cover plate installed' : 'No cover plate: the box and terminals are exposed'];
    case 'junction-box':
      return [state.props.cover ? 'Blank cover screwed on' : 'No cover: wire nuts and splices hanging out of the box'];
    case 'panel':
      return [state.props.labeled ? 'Circuit directory: every breaker labeled' : 'Circuit directory: blank'];
    case 'sink':
      return [
        state.props.supplies === 'ok'
          ? 'Faucet: hot on the left, cold on the right'
          : 'Faucet: runs cold on the left, hot on the right',
        state.props.cleanout ? 'Cleanout plug on the drain' : 'No cleanout on the drain',
      ];
    case 'water-heater':
      return [state.props.tprEndThreaded ? 'TPR pipe end: threaded' : 'TPR pipe end: plain cut'];
    case 'toilet':
      return [];
    case 'stud-bay': {
      const lines = [cableRun(state.props)];
      if (state.props.notchDepthIn > 0) lines.push('A notch is cut into one stud face');
      return lines;
    }
    case 'header':
      return [];
    case 'joist': {
      const p = state.props;
      const lines: string[] = [];
      if (p.notchDepthIn > 0) lines.push('A notch is cut into the bottom edge');
      if (p.holeDiaIn > 0) lines.push('A hole is bored through the joist');
      return lines;
    }
  }
}
