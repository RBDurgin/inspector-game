import type { Vec2 } from '../world/geometry';

export interface MoveInput {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
}

export const PLAYER = {
  radius: 0.3,
  standHeight: 1.8,
  crouchHeight: 1.15,
  /** Eye is this far below the top of the body. */
  eyeOffset: 0.12,
  walkSpeed: 2.6,
  sprintSpeed: 4.2,
  crouchSpeed: 1.3,
  /** How fast the eye height eases toward its target (1/s). */
  crouchEase: 12,
} as const;

/**
 * Unit-length (or zero) direction on the XZ plane from the movement keys.
 * `yaw` is the camera's rotation about +Y in radians; at yaw 0 the camera looks down -Z (three.js convention).
 */
export function wishDirection(input: MoveInput, yaw: number): Vec2 {
  const f = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
  const s = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (f === 0 && s === 0) return { x: 0, z: 0 };
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  // forward = (-sin, -cos), right = (cos, -sin)
  const x = -sin * f + cos * s;
  const z = -cos * f - sin * s;
  const len = Math.hypot(x, z);
  return { x: x / len, z: z / len };
}

export function moveSpeed(input: MoveInput, crouched: boolean): number {
  if (crouched) return PLAYER.crouchSpeed;
  return input.sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
}
