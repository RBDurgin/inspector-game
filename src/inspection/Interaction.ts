import * as THREE from 'three';
import type { Box } from '../world/geometry';
import type { Inspectable } from './Inspectable';
import { pickTarget, type Target } from './targeting';

/** Center-screen raycast from the camera: tracks and highlights the inspectable under the reticle. */
export class Interaction {
  private readonly targets: Target[];
  private readonly byId: Map<string, Inspectable>;
  private current: Inspectable | null = null;
  private readonly dir = new THREE.Vector3();

  constructor(
    inspectables: readonly Inspectable[],
    private readonly occluders: readonly Box[],
  ) {
    this.targets = inspectables.map((i) => ({ id: i.id, box: i.hitbox }));
    this.byId = new Map(inspectables.map((i) => [i.id, i]));
  }

  get hovered(): Inspectable | null {
    return this.current;
  }

  update(camera: THREE.Camera): Inspectable | null {
    camera.getWorldDirection(this.dir);
    const pick = pickTarget(camera.position, this.dir, this.targets, this.occluders);
    this.setCurrent(pick ? (this.byId.get(pick.id) ?? null) : null);
    return this.current;
  }

  clear(): void {
    this.setCurrent(null);
  }

  private setCurrent(next: Inspectable | null): void {
    if (next === this.current) return;
    this.current?.setHighlighted(false);
    next?.setHighlighted(true);
    this.current = next;
  }
}
