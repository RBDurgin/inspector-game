import type * as THREE from 'three';
import type { FixtureState } from '../../inspection/props';
import { junctionBox, lightSwitch, outlet, panel } from './electrical';
import { header, joist, studBay } from './framing';
import { sink, toilet, waterHeater } from './plumbing';
import type { FixtureMesh } from './rig';

const still = (object: THREE.Group): FixtureMesh => ({ object, access: null });

/**
 * Builds a fixture from its resolved state, in its local frame: back-center at the origin, front facing +z. Fixtures
 * with a door or cover (`inspection/access.ts`) also return the parts that move when it opens.
 */
export function createFixture(state: FixtureState): FixtureMesh {
  switch (state.kind) {
    case 'outlet':
      return still(outlet(state.props));
    case 'switch':
      return still(lightSwitch(state.props));
    case 'junction-box':
      return still(junctionBox(state.props));
    case 'panel':
      return panel(state.props);
    case 'sink':
      return sink(state.props);
    case 'toilet':
      return still(toilet());
    case 'water-heater':
      return waterHeater(state.props);
    case 'stud-bay':
      return still(studBay(state.props));
    case 'header':
      return still(header(state.props));
    case 'joist':
      return still(joist(state.props));
  }
}
