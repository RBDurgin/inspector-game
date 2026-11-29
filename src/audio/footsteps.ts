// Pure: when to play a footstep. Distance walked accumulates, and a step sounds once per stride, which is
// shorter when crouched and longer when sprinting.

export type Gait = 'crouch' | 'walk' | 'sprint';

/** Metres per footstep for each gait. */
export const STRIDE: Record<Gait, number> = { crouch: 0.55, walk: 0.75, sprint: 1.0 };

/** The first step sounds after this fraction of a stride, so starting to move is heard quickly. */
const FIRST_STEP = 0.35;

export class StepCadence {
  private travelled = 0;
  private moving = false;

  /** Adds the distance moved this frame; returns true when a footstep should play. */
  advance(distance: number, gait: Gait): boolean {
    const stride = STRIDE[gait];
    if (distance <= 1e-6) {
      // Standing still resets, so the next start begins with a quick first step.
      this.moving = false;
      this.travelled = 0;
      return false;
    }
    if (!this.moving) {
      this.moving = true;
      this.travelled = stride * (1 - FIRST_STEP);
    }
    this.travelled += distance;
    if (this.travelled < stride) return false;
    this.travelled %= stride;
    return true;
  }
}
