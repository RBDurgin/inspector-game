// Pure: how the held tool moves. Equipping raises it, walking sways it, and each tool has its own use animation.
// Every curve starts and ends at rest, so the ViewModel can stack them without snapping.
import { clamp01, easeInOutQuad, easeOutCubic, pulse } from '../core/anim';
import type { Gait } from '../audio/footsteps';
import type { Wiring } from '../inspection/props';
import type { ToolId } from '../inspection/tools/types';

/** An offset from the tool's rest pose in camera space (meters, radians), plus tool-specific bits. */
export interface ViewPose {
  dx: number;
  dy: number;
  dz: number;
  pitch: number;
  roll: number;
  /** 0–1: how far the tape's blade is out. */
  extend: number;
  /** The tester's lights or the meter's screen are on. */
  lit: boolean;
}

export const REST: Readonly<ViewPose> = { dx: 0, dy: 0, dz: 0, pitch: 0, roll: 0, extend: 0, lit: false };

/** Seconds each tool's use animation lasts. */
export const USE_DURATION: Record<ToolId, number> = {
  tape: 0.75,
  tester: 1.3,
  level: 0.9,
  flashlight: 0.22,
  moisture: 1.1,
};

export const NOPE_DURATION = 0.35;
/** Seconds to raise or lower a tool. */
export const EQUIP_SECONDS = 0.2;

/** Longest the tape blade is drawn, in meters. */
export const MAX_BLADE = 0.9;
/** The blade reaches toward the target, which sits about this far beyond the tape's case. */
const BLADE_OFFSET = 0.45;

/** 0 → 1 over [0, rise], held, then 1 → 0 over [1 − fall, 1]. */
export function plateau(u: number, rise: number, fall: number): number {
  const x = clamp01(u);
  if (x < rise) return easeOutCubic(x / rise);
  if (x > 1 - fall) return 1 - easeInOutQuad((x - (1 - fall)) / fall);
  return 1;
}

/** The pose `t` seconds into using `tool`; at rest before 0 and after its duration. */
export function useAnim(tool: ToolId, t: number): ViewPose {
  const dur = USE_DURATION[tool];
  if (t <= 0 || t >= dur) return { ...REST };
  const u = t / dur;
  switch (tool) {
    case 'tape': {
      // Thumb the lock, run the blade out, let it zip back.
      const out = pulse(u, 0.45);
      return { ...REST, dz: -0.03 * out, pitch: 0.06 * out, extend: out };
    }
    case 'tester':
    case 'moisture': {
      // Jab it in, hold while it reads, pull it back.
      const jab = plateau(u, 0.22, 0.22);
      const reading = u >= 0.22 && u <= 0.78;
      return { ...REST, dz: -0.13 * jab, dy: 0.03 * jab, pitch: 0.12 * jab, lit: reading };
    }
    case 'level': {
      // Set it down, it rocks, it settles.
      const set = plateau(u, 0.2, 0.25);
      const rock = 0.09 * Math.sin(u * Math.PI * 4) * (1 - u) * set;
      return { ...REST, dz: -0.06 * set, dy: 0.04 * set, roll: rock };
    }
    case 'flashlight': {
      // The thumb click: a small nod.
      return { ...REST, pitch: -0.07 * pulse(u, 0.3) };
    }
  }
}

/** A quick shake when the tool has nothing to do. */
export function nopeAnim(t: number): ViewPose {
  if (t <= 0 || t >= NOPE_DURATION) return { ...REST };
  const u = t / NOPE_DURATION;
  return { ...REST, roll: 0.07 * Math.sin(u * Math.PI * 4) * (1 - u), dx: 0.008 * Math.sin(u * Math.PI * 2) };
}

/** `k` = 0 holstered (below the screen) … 1 raised. */
export function equipPose(k: number): ViewPose {
  const down = 1 - easeOutCubic(k);
  return { ...REST, dy: -0.3 * down, pitch: -0.6 * down };
}

/** How hard each gait sways the tool. */
export const BOB_AMP: Record<Gait, number> = { crouch: 0.6, walk: 1, sprint: 1.7 };

/** Advances the sway's phase by a step's distance: one full side-to-side sway every two strides. */
export function bobPhase(phase: number, distance: number, stride: number): number {
  return phase + (distance / stride) * Math.PI;
}

/** The sway at `phase`, scaled by `amp` (0 standing still). */
export function bob(phase: number, amp: number): Pick<ViewPose, 'dx' | 'dy'> {
  return { dx: 0.009 * amp * Math.sin(phase), dy: -0.008 * amp * Math.abs(Math.cos(phase)) };
}

/** How long the tape's blade should be to reach a target `distance` meters from the eye, clamped. */
export function bladeLength(distance: number): number {
  return Math.min(MAX_BLADE, Math.max(0.05, distance - BLADE_OFFSET));
}

/**
 * The three lights of a plug-in receptacle tester, left to right (red, amber, amber), the way the chart on a real
 * one reads: correct is the two ambers, an open ground just the middle, hot/neutral reversed red and middle.
 */
export function testerLights(wiring: Wiring): readonly [boolean, boolean, boolean] {
  switch (wiring) {
    case 'ok':
      return [false, true, true];
    case 'open-ground':
      return [false, true, false];
    case 'reversed':
      return [true, true, false];
  }
}

/** Sums poses (the booleans OR together). */
export function addPoses(...poses: Partial<ViewPose>[]): ViewPose {
  const out = { ...REST };
  for (const p of poses) {
    out.dx += p.dx ?? 0;
    out.dy += p.dy ?? 0;
    out.dz += p.dz ?? 0;
    out.pitch += p.pitch ?? 0;
    out.roll += p.roll ?? 0;
    out.extend = Math.max(out.extend, p.extend ?? 0);
    out.lit = out.lit || (p.lit ?? false);
  }
  return out;
}
