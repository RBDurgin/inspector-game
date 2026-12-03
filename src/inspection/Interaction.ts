import * as THREE from 'three';
import type { Box } from '../world/geometry';
import type { Inspectable } from './Inspectable';
import { pickTarget, type Target } from './targeting';
import { NPC_TARGET_ID } from '../world/npc';

/** Anything the reticle can highlight. */
export interface Highlightable {
  setHighlighted(on: boolean): void;
}

/** What's under the reticle: an inspectable, the contractor, or nothing. */
export type Hover = { kind: 'item'; item: Inspectable; distance: number } | { kind: 'npc' } | null;

/** Center-screen raycast from the camera: tracks and highlights the inspectable (or the contractor) under the reticle. */
export class Interaction {
  private readonly targets: Target[];
  private readonly byId: Map<string, Inspectable>;
  private current: { id: string; highlight: Highlightable } | null = null;
  private readonly dir = new THREE.Vector3();

  constructor(
    inspectables: readonly Inspectable[],
    private readonly occluders: readonly Box[],
    private readonly npc: { box: Box; figure: Highlightable } | null = null,
  ) {
    this.targets = inspectables.map((i) => ({ id: i.id, box: i.hitbox }));
    if (npc) this.targets.push({ id: NPC_TARGET_ID, box: npc.box });
    this.byId = new Map(inspectables.map((i) => [i.id, i]));
  }

  update(camera: THREE.Camera): Hover {
    camera.getWorldDirection(this.dir);
    const pick = pickTarget(camera.position, this.dir, this.targets, this.occluders);
    if (pick?.id === NPC_TARGET_ID && this.npc) {
      this.setCurrent({ id: pick.id, highlight: this.npc.figure });
      return { kind: 'npc' };
    }
    const item = pick ? this.byId.get(pick.id) : undefined;
    this.setCurrent(item ? { id: item.id, highlight: item } : null);
    return item && pick ? { kind: 'item', item, distance: pick.distance } : null;
  }

  clear(): void {
    this.setCurrent(null);
  }

  private setCurrent(next: { id: string; highlight: Highlightable } | null): void {
    if (next?.id === this.current?.id) return;
    this.current?.highlight.setHighlighted(false);
    next?.highlight.setHighlighted(true);
    this.current = next;
  }
}
