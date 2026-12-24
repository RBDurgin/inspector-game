import * as THREE from 'three';
import { TOOL_IDS, type ToolId } from '../inspection/tools/types';
import { buildToolModel, type ToolModel } from '../world/toolModels';
import { approach } from '../core/anim';
import { STRIDE, type Gait } from '../audio/footsteps';
import {
  addPoses,
  BOB_AMP,
  bob,
  bobPhase,
  EQUIP_SECONDS,
  equipPose,
  NOPE_DURATION,
  nopeAnim,
  REST,
  USE_DURATION,
  useAnim,
  type ViewPose,
} from './viewAnim';

/** Where a held tool rests, in camera space: lower right, in front of the eye. */
const REST_POS = new THREE.Vector3(0.17, -0.16, -0.38);
const REST_YAW = 0.12;

/** What a use did: a reading (with the tape's blade length or the tester's lights), or nothing to do. */
export type UseOutcome =
  | { kind: 'ok'; blade?: number; lights?: readonly [boolean, boolean, boolean] }
  | { kind: 'nope' };

/**
 * The tool in the inspector's hand. It lives in its own scene, drawn after the world over a cleared depth buffer,
 * so it never clips into a wall you're standing against. The motion comes from the pure curves in `viewAnim.ts`.
 */
export class ViewModel {
  private readonly scene = new THREE.Scene();
  private readonly holder = new THREE.Group();
  private readonly models = new Map<ToolId, ToolModel>();
  private shown: ToolId | null = null;
  private wanted: ToolId | null = null;
  /** 0 holstered … 1 raised. */
  private raise = 0;
  private use: { tool: ToolId | null; t: number; outcome: UseOutcome } | null = null;
  private phase = 0;
  private amp = 0;
  visible = true;

  constructor() {
    this.scene.add(new THREE.HemisphereLight(0xf2f4ff, 0x5a4a3a, 1.4));
    const key = new THREE.DirectionalLight(0xfff4e0, 1.6);
    key.position.set(-1, 2, 1);
    this.scene.add(key, this.holder);
  }

  /** Builds every tool and compiles its shaders up front, so first equipping one doesn't stall a frame. */
  precompile(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    for (const id of TOOL_IDS) this.model(id);
    renderer.compile(this.scene, camera);
  }

  /** Raises `tool` (lowering the one in hand first), or puts the tool away. */
  equip(tool: ToolId | null): void {
    this.wanted = tool;
    this.use = null;
  }

  /** Plays the held tool's use animation, or a shake when it had nothing to do. */
  play(outcome: UseOutcome): void {
    if (!this.shown || this.shown !== this.wanted) return;
    this.use = { tool: outcome.kind === 'ok' ? this.shown : null, t: 0, outcome };
    const m = this.models.get(this.shown)!;
    if (m.leds) {
      const lights = outcome.kind === 'ok' ? outcome.lights : undefined;
      m.leds.forEach((led, i) => (led.userData.on = lights?.[i] ?? false));
    }
  }

  /** `move` is the player's last step (null while they can't move: panels open, paused). */
  update(dt: number, move: { distance: number; gait: Gait } | null): void {
    // Lower the old tool, swap, raise the new one.
    if (this.shown !== this.wanted) {
      this.raise = approach(this.raise, 0, 1 / EQUIP_SECONDS, dt);
      if (this.raise === 0) this.show(this.wanted);
    } else if (this.shown) {
      this.raise = approach(this.raise, 1, 1 / EQUIP_SECONDS, dt);
    }

    const moving = move !== null && move.distance > 1e-4;
    this.amp = approach(this.amp, moving ? BOB_AMP[move.gait] : 0, 6, dt);
    if (moving) this.phase = bobPhase(this.phase, move.distance, STRIDE[move.gait]);

    let usePose: Partial<ViewPose> = REST;
    if (this.use) {
      this.use.t += dt;
      const { tool, t } = this.use;
      usePose = tool ? useAnim(tool, t) : nopeAnim(t);
      if (t >= (tool ? USE_DURATION[tool] : NOPE_DURATION)) this.use = null;
    }
    this.apply(addPoses(equipPose(this.raise), bob(this.phase, this.amp), usePose));
  }

  /** Draws the held tool over the world; call after rendering the world, with `autoClear` off. */
  render(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    if (!this.visible || !this.shown) return;
    this.holder.position.copy(camera.position);
    this.holder.quaternion.copy(camera.quaternion);
    renderer.clearDepth();
    renderer.render(this.scene, camera);
  }

  private show(tool: ToolId | null): void {
    if (this.shown) this.models.get(this.shown)!.root.visible = false;
    this.shown = tool;
    if (!tool) return;
    this.model(tool).root.visible = true;
  }

  /** The tool's model, built hidden the first time it's asked for. */
  private model(tool: ToolId): ToolModel {
    let m = this.models.get(tool);
    if (!m) {
      m = buildToolModel(tool);
      m.root.visible = false;
      this.models.set(tool, m);
      this.holder.add(m.root);
    }
    return m;
  }

  private apply(p: ViewPose): void {
    if (!this.shown) return;
    const m = this.models.get(this.shown)!;
    m.root.position.set(REST_POS.x + p.dx, REST_POS.y + p.dy, REST_POS.z + p.dz);
    m.root.rotation.set(p.pitch, REST_YAW, p.roll);
    const out = this.use?.outcome;
    if (m.blade && m.hook) {
      const len = Math.max(0.0001, p.extend * (out?.kind === 'ok' ? (out.blade ?? 0) : 0));
      m.blade.scale.z = len;
      m.hook.position.z = (m.hook.userData.z0 as number) - len;
    }
    if (m.leds) for (const led of m.leds) led.emissiveIntensity = p.lit && led.userData.on ? 2.2 : 0;
    if (m.screen) m.screen.emissiveIntensity = p.lit ? 1.2 : 0;
    if (m.bubble) m.bubble.position.x = -p.roll * 0.25;
  }
}
