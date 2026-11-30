import type * as THREE from 'three';
import type { FixtureState } from '../../inspection/props';
import { junctionBox, lightSwitch, outlet, panel } from './electrical';
import { header, joist, studBay } from './framing';
import { sink, toilet, waterHeater } from './plumbing';

/** Builds a fixture from its resolved state, in its local frame: back-center at the origin, front facing +z. */
export function createFixture(state: FixtureState): THREE.Group {
  switch (state.kind) {
    case 'outlet':
      return outlet(state.props);
    case 'switch':
      return lightSwitch(state.props);
    case 'junction-box':
      return junctionBox(state.props);
    case 'panel':
      return panel();
    case 'sink':
      return sink();
    case 'toilet':
      return toilet();
    case 'water-heater':
      return waterHeater(state.props);
    case 'stud-bay':
      return studBay(state.props);
    case 'header':
      return header(state.props);
    case 'joist':
      return joist(state.props);
  }
}
