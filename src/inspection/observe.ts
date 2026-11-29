// Pure: what the inspector sees by eye, without tools. These lines reveal the codebook's 'visual' defects.
import type { FixtureState } from './props';

export function observe(state: FixtureState): string[] {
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
  }
}
