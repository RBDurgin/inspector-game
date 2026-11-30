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
import { ReadingLog } from '../inspection/readingLog';
import { observe } from '../inspection/observe';
import { TOOLS, useTool } from '../inspection/tools';
import { TOOL_IDS, type ToolId } from '../inspection/tools/types';
import { violationsOf } from '../inspection/truth';
import { defectOverrides, rollDefects, type ActiveDefect, type Difficulty } from '../scoring/seed';
import { scoreReport, type ItemTruth, type ReportScore, type Verdict } from '../scoring/scoring';
import { SubmitDialog } from '../ui/submitDialog';
import { ReportScreen } from '../ui/reportScreen';
import { BriefingScreen } from '../ui/briefingScreen';
import { buildBriefing, type Briefing } from '../inspection/briefing';
import type { Sfx } from '../audio/Sfx';
import { StepCadence } from '../audio/footsteps';

/**
 * Title → Briefing → Inspecting → Report. The title screen runs before the Game exists (see main.ts); `begin()`
 * leaves the `title` state for the work order. While inspecting, the clipboard panel, the submit dialog, the briefing
 * (B reopens it), and the pause screen all release the pointer.
 */
export type GameState = 'title' | 'briefing' | 'inspecting' | 'clipboard' | 'submit' | 'paused' | 'report';

/** States that release the pointer on purpose, so losing the lock doesn't pause. */
const UNLOCKED_STATES: ReadonlySet<GameState> = new Set(['briefing', 'clipboard', 'submit', 'report']);

export interface GameOptions {
  debug?: boolean;
  seed: number;
  difficulty: Difficulty;
  sfx: Sfx;
  /** Starts a run with the given seed, or a new one (the report's replay / next buttons). */
  onRestart: (seed: number | null) => void;
  /** Goes back to the title screen. */
  onTitle: () => void;
}

/** Footstep loudness by gait. */
const STEP_VOLUME = { crouch: 0.45, walk: 0.8, sprint: 1.1 } as const;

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
  private readonly readings = new ReadingLog();
  private readonly flashlight: THREE.SpotLight;
  private readonly submitDialog: SubmitDialog;
  private readonly reportScreen: ReportScreen;
  private readonly briefingScreen: BriefingScreen;
  readonly briefing: Briefing;
  private readonly inspectables: Inspectable[];
  /** The defects seeded this run. */
  readonly defects: ActiveDefect[];
  /** What each item really has wrong with it, in level order. */
  readonly truth: ItemTruth[];
  /** The level with items at their seeded positions; tools measure this one. */
  private readonly placed: LevelDef;
  private result: ReportScore | null = null;
  private readonly timer = new THREE.Timer();
  private readonly steps = new StepCadence();
  private state: GameState = 'title';
  private tool: ToolId | null = null;

  constructor(
    container: HTMLElement,
    private readonly level: LevelDef,
    private readonly opts: GameOptions,
  ) {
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
    // The camera joins the scene so the flashlight (its child) lights the world.
    this.scene.add(this.camera);
    this.flashlight = new THREE.SpotLight(0xfff6e0, 3, 10, 0.32, 0.45, 1.5);
    this.flashlight.position.set(0.12, -0.08, 0);
    this.flashlight.target.position.set(0, 0, -1);
    this.flashlight.visible = false;
    this.camera.add(this.flashlight, this.flashlight.target);

    this.defects = rollDefects(level, opts.seed, opts.difficulty);
    const built = buildLevel(level, { debug: opts.debug ?? false, overrides: defectOverrides(this.defects) });
    this.inspectables = built.inspectables;
    this.placed = built.level;
    this.truth = built.inspectables.map((i) => ({ id: i.id, violations: violationsOf(built.level, i.def, i.state) }));
    this.scene.add(built.root);

    this.player = new FirstPersonController(this.camera, document.body, this.input, built.colliders, level.spawn);
    this.interaction = new Interaction(built.inspectables, built.walls);
    this.hud = new Hud(container);
    this.clipboard = new Clipboard(built.inspectables.map((i) => ({ id: i.id, trade: FIXTURE_TRADE[i.def.fixture] })));
    this.clipboardPanel = new ClipboardPanel(container);
    this.submitDialog = new SubmitDialog(container);
    this.reportScreen = new ReportScreen(container);
    this.briefing = buildBriefing(level, opts.seed, opts.difficulty);
    this.briefingScreen = new BriefingScreen(container);
    this.updateProgress();
    if (opts.debug) this.hud.setDebugTruth(this.debugTruthLines());

    this.overlay = new Overlay(container);
    this.overlay.hide();
    this.overlay.el.addEventListener('click', () => {
      if (this.state === 'title') this.openBriefing();
      else this.player.controls.lock();
    });
    this.player.controls.addEventListener('lock', () => {
      // Drop the click that (re)locked the pointer so it doesn't fire the equipped tool.
      this.input.clear();
      this.state = 'inspecting';
      this.overlay.hide();
      this.hud.setVisible(true);
    });
    this.player.controls.addEventListener('unlock', () => {
      this.input.clear();
      if (UNLOCKED_STATES.has(this.state)) return;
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

  /** The scored report, once submitted. */
  get report(): ReportScore | null {
    return this.result;
  }

  /** The inspector's tags (exposed for debugging). */
  get tags(): Clipboard {
    return this.clipboard;
  }

  /** Tool readings taken so far (exposed for debugging). */
  get toolReadings(): ReadingLog {
    return this.readings;
  }

  start(): void {
    this.renderer.setAnimationLoop((t: number) => this.frame(t));
  }

  /** Opens the work order that leads into the inspection. */
  begin(): void {
    if (this.state === 'title') this.openBriefing();
  }

  private frame(t: number): void {
    this.timer.update(t);
    const dt = Math.min(this.timer.getDelta(), MAX_DT);
    if (this.state === 'inspecting' && this.player.controls.isLocked) {
      this.player.update(dt);
      const { distance, gait } = this.player.lastMove;
      if (this.steps.advance(distance, gait)) this.opts.sfx.play('step', { volume: STEP_VOLUME[gait] });
      this.updateInteraction();
    }
    this.renderer.render(this.scene, this.camera);
  }

  private updateInteraction(): void {
    this.updateToolSelection();
    const target = this.interaction.update(this.camera);
    const tag = target ? this.clipboard.get(target.id) : undefined;
    this.hud.setTarget(target?.def.name ?? null, tag ? tagLabel(tag) : null, this.tool ? TOOLS[this.tool].name : null);
    // Always consume presses so one aimed at nothing doesn't fire later on the next hover.
    const use = this.input.consumePress('Mouse0');
    const inspect = this.input.consumePress('KeyE');
    const submit = this.input.consumePress('KeyR');
    const brief = this.input.consumePress('KeyB');
    if (this.input.consumePress('KeyM')) this.toggleSound();
    if (use && this.tool) this.useToolOn(this.tool, target);
    if (inspect && target) this.openClipboard(target);
    else if (submit) this.openSubmit();
    else if (brief) this.openBriefing();
  }

  /** Number keys equip a tool; pressing the equipped tool's key again puts it away. */
  private updateToolSelection(): void {
    for (const id of TOOL_IDS) {
      const key = TOOLS[id].key;
      if (!this.input.consumePress(`Digit${key}`) && !this.input.consumePress(`Numpad${key}`)) continue;
      const next = id === this.tool ? null : id;
      this.opts.sfx.play(next ? 'equip' : 'holster');
      this.setTool(next);
    }
  }

  private toggleSound(): void {
    const muted = this.opts.sfx.toggleMuted();
    this.hud.toast(`Sound ${muted ? 'off' : 'on'}`);
    this.opts.sfx.play('click');
  }

  private setTool(tool: ToolId | null): void {
    this.tool = tool;
    this.flashlight.visible = tool === 'flashlight';
    this.hud.setTool(tool);
  }

  private useToolOn(tool: ToolId, target: Inspectable | null): void {
    const name = TOOLS[tool].name;
    if (!target) {
      // The flashlight is useful on its own; the others need something to measure.
      if (tool === 'flashlight') return this.opts.sfx.play('tool-flashlight');
      this.opts.sfx.play('nope');
      this.hud.toast(`Aim at a fixture to use the ${name.toLowerCase()}.`);
      return;
    }
    const result = useTool(tool, { def: target.def, state: target.state, level: this.placed });
    if (!result.ok) {
      this.opts.sfx.play('nope');
      this.hud.toast(result.message);
      return;
    }
    this.opts.sfx.play(`tool-${tool}`);
    this.readings.record(target.id, result.reading);
    this.hud.toastReading(`${name} · ${target.def.name}`, result.reading.lines);
  }

  private openClipboard(target: Inspectable): void {
    this.state = 'clipboard';
    this.hud.setTarget(null);
    this.player.controls.unlock();
    this.opts.sfx.play('paper');
    this.clipboardPanel.open({
      name: target.def.name,
      trade: FIXTURE_TRADE[target.def.fixture],
      current: this.clipboard.get(target.id),
      observations: observe(target.state),
      readings: this.readings.get(target.id),
      onTag: (tag) => {
        this.clipboard.set(target.id, tag);
        this.opts.sfx.play(tag.kind === 'ok' ? 'tag-ok' : 'tag');
        this.hud.toast(`${target.def.name}: ${tagLabel(tag)}`);
      },
      onClear: () => {
        this.clipboard.clear(target.id);
        this.opts.sfx.play('click');
        this.hud.toast(`${target.def.name}: tag cleared`);
      },
      onClose: () => this.closeClipboard(),
    });
  }

  private closeClipboard(): void {
    this.updateProgress();
    this.resumeInspecting();
  }

  /** Before the run, the work order leads into the inspection; mid-run (B), it's a reference. */
  private openBriefing(): void {
    const first = this.state === 'title';
    this.state = 'briefing';
    this.overlay.hide();
    this.hud.setTarget(null);
    if (this.player.controls.isLocked) this.player.controls.unlock();
    // The title's start button already stamped; a reopened work order rustles.
    if (!first) this.opts.sfx.play('paper');
    this.briefingScreen.open({
      briefing: this.briefing,
      startLabel: first ? 'Start inspection' : 'Back to work',
      onStart: () => this.resumeInspecting(),
    });
  }

  private openSubmit(): void {
    this.state = 'submit';
    this.hud.setTarget(null);
    this.player.controls.unlock();
    this.opts.sfx.play('paper');
    const s = this.clipboard.summary();
    this.submitDialog.open({
      tagged: s.tagged,
      total: s.total,
      cited: s.cited,
      onVerdict: (v) => this.submitReport(v),
      onCancel: () => this.resumeInspecting(),
    });
  }

  /** Locks the clipboard, scores it against the truth, and shows the report. Public for debug scripts. */
  submitReport(verdict: Verdict): ReportScore {
    if (this.result) return this.result;
    this.clipboard.lock();
    this.result = scoreReport(this.truth, new Map(this.clipboard.entries()), verdict);
    this.state = 'report';
    this.setTool(null);
    this.interaction.clear();
    this.hud.setTarget(null);
    this.hud.setVisible(false);
    this.overlay.hide();
    if (this.player.controls.isLocked) this.player.controls.unlock();
    this.opts.sfx.play('stamp');
    this.opts.sfx.playJingle(this.result.grade);
    this.reportScreen.show({
      score: this.result,
      names: new Map(this.inspectables.map((i) => [i.id, i.def.name])),
      seed: this.opts.seed,
      difficulty: this.opts.difficulty,
      onReplay: () => this.opts.onRestart(this.opts.seed),
      onNew: () => this.opts.onRestart(null),
      onTitle: () => this.opts.onTitle(),
    });
    return this.result;
  }

  private debugTruthLines(): string[] {
    const names = new Map(this.inspectables.map((i) => [i.id, i.def.name]));
    const lines = this.truth
      .filter((t) => t.violations.length > 0)
      .map((t) => `${names.get(t.id) ?? t.id}: ${t.violations.join(', ')}`);
    return lines.length ? lines : ['(clean house)'];
  }

  private resumeInspecting(): void {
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
    this.overlay.show('Paused', `Click to resume · ${this.level.name} · seed ${this.opts.seed} · ${this.opts.difficulty}`);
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
