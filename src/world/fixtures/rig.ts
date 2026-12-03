import type * as THREE from 'three';
import type { Vec3 } from '../geometry';

/** A part that moves when the fixture's access opens: it turns by `dRotY` and/or slides by `dPos` from where it's built. */
export interface Mover {
  node: THREE.Object3D;
  dRotY?: number;
  dPos?: Vec3;
}

/** The moving parts of a fixture's door or cover (see `inspection/access.ts`). */
export interface AccessRig {
  movers: Mover[];
  /** Something that flickers while open (the water heater's flame). */
  glow?: THREE.Object3D;
}

export interface FixtureMesh {
  object: THREE.Group;
  /** Null for fixtures without a door or cover. */
  access: AccessRig | null;
}
