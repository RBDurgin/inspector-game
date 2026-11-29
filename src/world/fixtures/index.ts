import type * as THREE from 'three';
import type { FixtureKind } from '../levelTypes';
import { lightSwitch, outlet, panel } from './electrical';
import { sink, toilet, waterHeater } from './plumbing';

const FACTORIES: Record<FixtureKind, () => THREE.Group> = {
  outlet,
  switch: lightSwitch,
  panel,
  sink,
  toilet,
  'water-heater': waterHeater,
};

/** Builds a fixture in its local frame: back-center at the origin, front facing +z. */
export function createFixture(kind: FixtureKind): THREE.Group {
  return FACTORIES[kind]();
}
