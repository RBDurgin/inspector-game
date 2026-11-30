// Pure geometry for the contractor NPC: a person-sized box that blocks movement and can be aimed at.
import type { Box } from './geometry';
import type { NpcPlacement } from './levelTypes';

/** Square footprint (so turning the figure never changes its box) and height, in meters. */
export const NPC_SIZE = { w: 0.5, h: 1.8 } as const;

/** Extra margin around the aim box. */
export const NPC_HIT_PAD = 0.05;

/** The aim target id for the contractor; never a valid inspectable id. */
export const NPC_TARGET_ID = '@contractor';

export function npcBox(p: NpcPlacement, pad = 0): Box {
  const h = NPC_SIZE.w / 2 + pad;
  return {
    minX: p.pos.x - h,
    maxX: p.pos.x + h,
    minY: -pad,
    maxY: NPC_SIZE.h + pad,
    minZ: p.pos.z - h,
    maxZ: p.pos.z + h,
  };
}

export function npcHitbox(p: NpcPlacement): Box {
  return npcBox(p, NPC_HIT_PAD);
}

/** The yaw (degrees, three.js `rotation.y` convention: 0 faces +z) that turns a figure at `from` toward `to`. */
export function yawToward(from: { x: number; z: number }, to: { x: number; z: number }): number {
  return (Math.atan2(to.x - from.x, to.z - from.z) * 180) / Math.PI;
}
