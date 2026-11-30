import * as THREE from 'three';
import type { ContractorLook } from '../data/contractors';
import type { NpcPlacement } from './levelTypes';
import { block, cylinder, mat } from './fixtures/parts';

const HIGHLIGHT = new THREE.Color(0x4a3400);
const BLACK = new THREE.Color(0x000000);

/** The contractor: a blocky figure in a hard hat, built from primitives, facing local +z. */
export class NpcFigure {
  readonly object = new THREE.Group();
  private readonly materials: THREE.MeshStandardMaterial[];
  private highlighted = false;

  constructor(look: ContractorLook, placement: NpcPlacement) {
    const skin = mat(look.skin, 0.7);
    const shirt = mat(look.shirt, 0.85);
    const pants = mat(look.pants, 0.9);
    const hat = mat(look.hat, 0.4);
    const boots = mat(0x3a2a1c, 0.9);
    const vest = mat(0xe8ff3a, 0.6);
    this.materials = [skin, shirt, pants, hat, boots, vest];

    const o = this.object;
    o.add(block(0.13, 0.1, 0.24, -0.15, 0, -0.08, boots), block(0.13, 0.1, 0.24, 0.02, 0, -0.08, boots));
    o.add(block(0.13, 0.75, 0.16, -0.15, 0.1, -0.08, pants), block(0.13, 0.75, 0.16, 0.02, 0.1, -0.08, pants));
    o.add(block(0.4, 0.6, 0.22, -0.2, 0.85, -0.11, shirt));
    // Hi-vis vest panels over the shirt.
    o.add(block(0.14, 0.5, 0.01, -0.19, 0.9, 0.11, vest), block(0.14, 0.5, 0.01, 0.05, 0.9, 0.11, vest));
    // Arms, hanging, with a clipboard in the right hand.
    o.add(block(0.1, 0.55, 0.12, -0.31, 0.9, -0.06, shirt), block(0.1, 0.55, 0.12, 0.21, 0.9, -0.06, shirt));
    o.add(block(0.09, 0.09, 0.1, -0.305, 0.82, -0.05, skin), block(0.09, 0.09, 0.1, 0.215, 0.82, -0.05, skin));
    o.add(block(0.02, 0.3, 0.22, 0.31, 0.7, -0.08, mat(0x8a6a3e, 0.8)));
    o.add(block(0.1, 0.06, 0.1, -0.05, 1.45, -0.05, skin)); // neck
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), skin);
    head.position.set(0, 1.6, 0);
    o.add(head);
    // Hard hat: a dome and a brim.
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), hat);
    dome.position.set(0, 1.64, 0);
    o.add(dome, cylinder(0.17, 0.015, 0, 1.635, 0.02, hat));

    o.position.set(placement.pos.x, 0, placement.pos.z);
    this.setYaw(placement.rotY);
    o.name = 'npc:contractor';
  }

  setYaw(deg: number): void {
    this.object.rotation.y = THREE.MathUtils.degToRad(deg);
  }

  setHighlighted(on: boolean): void {
    if (on === this.highlighted) return;
    this.highlighted = on;
    for (const m of this.materials) m.emissive.copy(on ? HIGHLIGHT : BLACK);
  }
}
