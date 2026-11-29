import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import type { Box, Vec2 } from '../world/geometry';
import { moveAndCollide, overlapsAny, type Body } from '../world/collision';
import type { Input } from '../core/Input';
import { moveSpeed, PLAYER, wishDirection, type MoveInput } from './movement';
import type { Gait } from '../audio/footsteps';

/** Mouse-look via pointer lock, WASD + sprint + crouch, sliding collision against box colliders. */
export class FirstPersonController {
  readonly controls: PointerLockControls;
  private pos: Vec2;
  private crouched = false;
  private eyeHeight: number = PLAYER.standHeight - PLAYER.eyeOffset;
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');
  /** How far the player actually moved in the last update (after collision), and how. */
  private moved: { distance: number; gait: Gait } = { distance: 0, gait: 'walk' };

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    private readonly input: Input,
    private readonly colliders: readonly Box[],
    spawn: { pos: Vec2; yawDeg: number },
  ) {
    this.controls = new PointerLockControls(camera, domElement);
    this.pos = { ...spawn.pos };
    camera.quaternion.setFromEuler(new THREE.Euler(0, THREE.MathUtils.degToRad(spawn.yawDeg), 0, 'YXZ'));
    this.syncCamera();
  }

  get position(): Readonly<Vec2> {
    return this.pos;
  }

  get lastMove(): Readonly<{ distance: number; gait: Gait }> {
    return this.moved;
  }

  update(dt: number): void {
    this.moved = { distance: 0, gait: 'walk' };
    if (!this.controls.isLocked) return;
    const i = this.input;
    const move: MoveInput = {
      forward: i.isDown('KeyW', 'ArrowUp'),
      back: i.isDown('KeyS', 'ArrowDown'),
      left: i.isDown('KeyA', 'ArrowLeft'),
      right: i.isDown('KeyD', 'ArrowRight'),
      sprint: i.isDown('ShiftLeft', 'ShiftRight'),
    };

    // Crouch while C is held; only stand up if there is headroom.
    const wantCrouch = i.isDown('KeyC');
    if (wantCrouch) this.crouched = true;
    else if (this.crouched && !overlapsAny(this.pos, this.body(false), this.colliders)) this.crouched = false;

    this.euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
    const dir = wishDirection(move, this.euler.y);
    const step = moveSpeed(move, this.crouched) * dt;
    if (step > 0 && (dir.x !== 0 || dir.z !== 0)) {
      const before = this.pos;
      this.pos = moveAndCollide(this.pos, { x: dir.x * step, z: dir.z * step }, this.body(this.crouched), this.colliders);
      this.moved = {
        distance: Math.hypot(this.pos.x - before.x, this.pos.z - before.z),
        gait: this.crouched ? 'crouch' : move.sprint ? 'sprint' : 'walk',
      };
    }

    const targetEye = (this.crouched ? PLAYER.crouchHeight : PLAYER.standHeight) - PLAYER.eyeOffset;
    this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, PLAYER.crouchEase * dt);
    this.syncCamera();
  }

  private body(crouched: boolean): Body {
    return { radius: PLAYER.radius, bottom: 0, top: crouched ? PLAYER.crouchHeight : PLAYER.standHeight };
  }

  private syncCamera(): void {
    this.camera.position.set(this.pos.x, this.eyeHeight, this.pos.z);
  }

  dispose(): void {
    this.controls.dispose();
  }
}
