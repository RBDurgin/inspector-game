import type * as THREE from 'three';
import { approach, easeInOutQuad } from '../core/anim';
import type { AccessRig } from './fixtures/rig';

/** Seconds for a door or cover to fully open or close. */
export const ACCESS_SECONDS = 0.4;

interface Pose {
  rotY: number;
  x: number;
  y: number;
  z: number;
}

interface Entry {
  rig: AccessRig;
  closed: Pose[];
  /** 0 closed … 1 open. */
  t: number;
  target: 0 | 1;
}

const poseOf = (o: THREE.Object3D): Pose => ({ rotY: o.rotation.y, x: o.position.x, y: o.position.y, z: o.position.z });

/** Swings doors and slides covers between their built (closed) pose and their open pose. */
export class AccessAnimator {
  private readonly entries = new Map<string, Entry>();
  private clock = 0;

  add(id: string, rig: AccessRig): void {
    this.entries.set(id, { rig, closed: rig.movers.map((m) => poseOf(m.node)), t: 0, target: 0 });
    if (rig.glow) rig.glow.visible = false;
  }

  set(id: string, open: boolean): void {
    const e = this.entries.get(id);
    if (e) e.target = open ? 1 : 0;
  }

  update(dt: number): void {
    this.clock += dt;
    for (const e of this.entries.values()) {
      if (e.t !== e.target) {
        e.t = approach(e.t, e.target, 1 / ACCESS_SECONDS, dt);
        const k = easeInOutQuad(e.t);
        e.rig.movers.forEach((m, i) => {
          const c = e.closed[i]!;
          m.node.rotation.y = c.rotY + (m.dRotY ?? 0) * k;
          m.node.position.set(c.x + (m.dPos?.x ?? 0) * k, c.y + (m.dPos?.y ?? 0) * k, c.z + (m.dPos?.z ?? 0) * k);
        });
      }
      const glow = e.rig.glow;
      if (glow) {
        glow.visible = e.t > 0;
        // A burner flame breathes a little.
        if (glow.visible) glow.scale.y = 1 + 0.12 * Math.sin(this.clock * 23) + 0.06 * Math.sin(this.clock * 7.3);
      }
    }
  }
}
