import * as THREE from 'three';
import { GAME_TITLE } from './meta';
import { Input } from './Input';
import { buildLevel } from '../world/LevelBuilder';
import type { LevelDef } from '../world/levelTypes';
import { FirstPersonController } from '../player/FirstPersonController';
import { Overlay } from '../ui/screens';
import { Hud } from '../ui/hud';
import { Interaction } from '../inspection/Interaction';
import type { Inspectable } from '../inspection/Inspectable';
import { Clipboard } from '../inspection/Clipboard';
import { tagLabel } from '../inspection/clipboardView';
import { FIXTURE_TRADE } from '../data/codebook';
import { ClipboardPanel } from '../ui/clipboardPanel';

/**
 * Title → Briefing → Inspecting → Report (Briefing and Report arrive in later milestones). While inspecting,
 * the clipboard panel and the pause screen both release the pointer.
 */
export type GameState = 'title' | 'inspecting' | 'clipboard' | 'paused';

export interface GameOptions {
  debug?: boolean;
}

const MAX_DT = 0.1;

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly input = new Input();
  private readonly player: FirstPersonController;
  private readonly overlay: Overlay;
  private readonly hud: Hud;
  private readonly interaction: Interaction;
  private readonly clipboard: Clipboard;
  private readonly clipboardPanel: ClipboardPanel;
  private readonly timer = new THREE.Timer();
  private state: GameState = 'title';

  constructor(container: HTMLElement, level: LevelDef, opts: GameOptions = {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);
    document.title = GAME_TITLE;

    this.scene.background = new THREE.Color(0x9cc3e0);
    this.scene.add(new THREE.HemisphereLight(0xdfeeff, 0x6b5a45, 0.8));
    const sun = new THREE.DirectionalLight(0xfff4e0, 1.2);
    sun.position.set(-6, 10, -4);
    this.scene.add(sun);

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 300);

    const built = buildLevel(level, opts.debug ? { debug: true } : {});
    this.scene.add(built.root);

    this.player = new FirstPersonController(this.camera, document.body, this.input, built.colliders, level.spawn);
    this.interaction = new Interaction(built.inspectables, built.walls);
    this.hud = new Hud(container);
    this.clipboard = new Clipboard(built.inspectables.map((i) => ({ id: i.id, trade: FIXTURE_TRADE[i.def.fixture] })));
    this.clipboardPanel = new ClipboardPanel(container);
    this.updateProgress();

    this.overlay = new Overlay(container);
    this.overlay.show(GAME_TITLE, `${level.name} · click to start inspecting`);
    this.overlay.el.addEventListener('click', () => this.player.controls.lock());
    this.player.controls.addEventListener('lock', () => {
      this.state = 'inspecting';
      this.overlay.hide();
      this.hud.setVisible(true);
    });
    this.player.controls.addEventListener('unlock', () => {
      this.input.clear();
      // Opening the clipboard releases the pointer on purpose; keep the item highlighted and don't pause.
      if (this.state === 'clipboard') return;
      this.pause();
    });
    document.addEventListener('pointerlockerror', () => {
      if (this.state === 'inspecting' && !this.player.controls.isLocked) this.pause();
    });

    window.addEventListener('resize', this.onResize);
  }

  get currentState(): GameState {
    return this.state;
  }

  /** The inspector's tags (exposed for debugging; M5 scores them). */
  get tags(): Clipboard {
    return this.clipboard;
  }

  start(): void {
    this.renderer.setAnimationLoop((t: number) => this.frame(t));
  }

  private frame(t: number): void {
    this.timer.update(t);
    const dt = Math.min(this.timer.getDelta(), MAX_DT);
    if (this.state === 'inspecting' && this.player.controls.isLocked) {
      this.player.update(dt);
      this.updateInteraction();
    }
    this.renderer.render(this.scene, this.camera);
  }

  private updateInteraction(): void {
    const target = this.interaction.update(this.camera);
    const tag = target ? this.clipboard.get(target.id) : undefined;
    this.hud.setTarget(target?.def.name ?? null, tag ? tagLabel(tag) : null);
    // Always consume E so a press aimed at nothing doesn't fire later on the next hover.
    const inspect = this.input.consumePress('KeyE');
    if (inspect && target) this.openClipboard(target);
  }

  private openClipboard(target: Inspectable): void {
    this.state = 'clipboard';
    this.hud.setTarget(null);
    this.player.controls.unlock();
    this.clipboardPanel.open({
      name: target.def.name,
      trade: FIXTURE_TRADE[target.def.fixture],
      current: this.clipboard.get(target.id),
      readings: [],
      onTag: (tag) => {
        this.clipboard.set(target.id, tag);
        this.hud.toast(`${target.def.name}: ${tagLabel(tag)}`);
      },
      onClear: () => {
        this.clipboard.clear(target.id);
        this.hud.toast(`${target.def.name}: tag cleared`);
      },
      onClose: () => this.closeClipboard(),
    });
  }

  private closeClipboard(): void {
    this.updateProgress();
    this.input.clear();
    this.state = 'inspecting';
    // Re-locking needs a user gesture; a click or key press that closed the panel counts (Escape doesn't).
    // If the browser refuses, the pointerlockerror handler shows the pause screen.
    // Call the API directly so a refusal doesn't surface as an unhandled promise rejection.
    const req: unknown = document.body.requestPointerLock();
    if (req instanceof Promise) req.catch(() => undefined);
  }

  private pause(): void {
    this.state = 'paused';
    this.interaction.clear();
    this.hud.setTarget(null);
    this.hud.setVisible(false);
    this.overlay.show('Paused', 'Click to resume');
  }

  private updateProgress(): void {
    const s = this.clipboard.summary();
    this.hud.setProgress(s.tagged, s.total);
  }

  private readonly onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };
}
