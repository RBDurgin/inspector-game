import { describe, expect, it } from 'vitest';
import { moveSpeed, PLAYER, wishDirection, type MoveInput } from '../src/player/movement';

const none: MoveInput = { forward: false, back: false, left: false, right: false, sprint: false };

describe('wishDirection', () => {
  it('is zero with no keys, or with opposing keys', () => {
    expect(wishDirection(none, 0)).toEqual({ x: 0, z: 0 });
    expect(wishDirection({ ...none, forward: true, back: true }, 1)).toEqual({ x: 0, z: 0 });
  });

  it('moves forward along -Z at yaw 0, right along +X', () => {
    const f = wishDirection({ ...none, forward: true }, 0);
    expect(f.x).toBeCloseTo(0);
    expect(f.z).toBeCloseTo(-1);
    const r = wishDirection({ ...none, right: true }, 0);
    expect(r.x).toBeCloseTo(1);
    expect(r.z).toBeCloseTo(0);
  });

  it('rotates with yaw (90° left turn faces -X)', () => {
    const f = wishDirection({ ...none, forward: true }, Math.PI / 2);
    expect(f.x).toBeCloseTo(-1);
    expect(f.z).toBeCloseTo(0);
  });

  it('normalizes diagonals so strafing is not faster', () => {
    const d = wishDirection({ ...none, forward: true, right: true }, 0.7);
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(1);
  });
});

describe('moveSpeed', () => {
  it('uses walk, sprint, and crouch speeds; crouch wins over sprint', () => {
    expect(moveSpeed(none, false)).toBe(PLAYER.walkSpeed);
    expect(moveSpeed({ ...none, sprint: true }, false)).toBe(PLAYER.sprintSpeed);
    expect(moveSpeed({ ...none, sprint: true }, true)).toBe(PLAYER.crouchSpeed);
  });
});
