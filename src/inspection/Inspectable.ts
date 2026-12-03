import * as THREE from 'three';
import type { Box } from '../world/geometry';
import type { InspectableDef } from '../world/levelTypes';
import type { FixtureState } from './props';
import type { AccessRig } from '../world/fixtures/rig';

const HIGHLIGHT = new THREE.Color(0x4a3400);

/** Runtime inspectable: its level data, resolved state (what tools read), its meshes, and the box the reticle aims at. */
export class Inspectable {
  private readonly materials: THREE.MeshStandardMaterial[] = [];
  private highlighted = false;

  constructor(
    readonly def: InspectableDef,
    readonly state: FixtureState,
    readonly object: THREE.Object3D,
    readonly hitbox: Box,
    /** The parts that move when its door or cover opens; null when it has none. */
    readonly access: AccessRig | null = null,
  ) {
    object.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
        if (!this.materials.includes(o.material)) this.materials.push(o.material);
      }
    });
  }

  get id(): string {
    return this.def.id;
  }

  setHighlighted(on: boolean): void {
    if (on === this.highlighted) return;
    this.highlighted = on;
    for (const m of this.materials) m.emissive.copy(on ? HIGHLIGHT : new THREE.Color(0x000000));
  }
}
