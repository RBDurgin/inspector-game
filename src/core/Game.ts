import * as THREE from 'three';
import { GAME_TITLE } from './meta';
import { Input } from './Input';
import { FrameStats } from './frameStats';
import { AdaptiveResolution } from './quality';
import { buildLevel, setRoomLight, type RoomLight } from '../world/LevelBuilder';
import { setToggle } from '../world/fixtures/electrical';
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
import { AccessLog, ACCESS, accessPrompt, hasAccess } from '../inspection/access';
import { AccessAnimator } from '../world/accessAnimator';
import { SwitchBoard, switchedRoom, switchPrompt } from '../inspection/switches';
import { ViewModel } from '../player/ViewModel';
import { bladeLength, testerLights } from '../player/viewAnim';
import { TOOLS, useTool } from '../inspection/tools';
import { TOOL_IDS, type ToolId } from '../inspection/tools/types';
import { violationsOf } from '../inspection/truth';
import { defectOverrides, type ActiveDefect, type Difficulty } from '../scoring/seed';
import { scoreReport, type ItemTruth, type ReportScore, type Verdict } from '../scoring/scoring';
import { houseFor, rollSeedFor, visitOf, type ClaimResult, type Revisit } from '../career/reinspect';
import { SubmitDialog } from '../ui/submitDialog';
import { ReportScreen } from '../ui/reportScreen';
import { BriefingScreen } from '../ui/briefingScreen';
import { buildBriefing, type Briefing } from '../inspection/briefing';
import type { Sfx } from '../audio/Sfx';
import { StepCadence } from '../audio/footsteps';
import { contractorFor, excuseFor, type Contractor } from '../data/contractors';
import { bribeReady, choose, start, view } from '../dialogue/engine';
import { FLAGS, type BribeOffer, type DialogueContext, type DialogueState } from '../dialogue/types';
import { rollBribe, rollDeflection } from '../dialogue/rolls';
import { DialoguePanel } from '../ui/dialoguePanel';
import { mumble } from '../audio/voice';
import { NpcFigure } from '../world/npcMesh';
import { npcHitbox, yawToward } from '../world/npc';

/**
 * Title → Briefing → Inspecting → Report. The title screen runs before the Game exists (see main.ts); `begin()`
 * leaves the `title` state for the work order. While inspecting, the clipboard panel, a conversation with the
 * contractor (T), the submit dialog, the briefing (B reopens it), and the pause screen all release the pointer.
 */
export type GameState =
  | 'title'
  | 'briefing'
  | 'inspecting'
  | 'clipboard'
  | 'dialogue'
  | 'submit'
  | 'paused'
  | 'report';

/** States that release the pointer on purpose, so losing the lock doesn't pause. */
const UNLOCKED_STATES: ReadonlySet<GameState> = new Set(['briefing', 'clipboard', 'dialogue', 'submit', 'report']);

/** States where the held tool shows (it stays in hand behind the clipboard and the conversation). */
const HANDS_STATES: ReadonlySet<GameState> = new Set(['inspecting', 'clipboard', 'dialogue']);

const TALK = { key: 'T', verb: 'Talk to' } as const;

export interface GameOptions {
  debug?: boolean;
  seed: number;
  difficulty: Difficulty;
  sfx: Sfx;
  /** Starts a run with the given seed, or a new one (the report's replay / next buttons). */
  onRestart: (seed: number | null) => void;
  /** Goes back to the title screen. */
  onTitle: () => void;
  /**
   * A career job: `file` records the scored report in the career when it's submitted (returning what changed, or
   * null if the job couldn't be filed), and `onOffice` goes back to the desk.
   */
  career?: { file: (score: ReportScore) => readonly string[] | null; onOffice: () => void };
  /** A re-inspection: the house is rebuilt with the contractor's claimed fixes (see `career/reinspect.ts`). */
  revisit?: Revisit | null;
}

/** Footstep loudness by gait. */
const STEP_VOLUME = { crouch: 0.45, walk: 0.8, sprint: 1.1 } as const;

const MAX_DT = 0.1;

const FLASHLIGHT_INTENSITY = 3;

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
  /** Which doors and covers are open, and the animation that swings them. */
  private readonly access = new AccessLog();
  private readonly doors = new AccessAnimator();
  /** Every switch's position and every room light, flipped with F. */
  private readonly switches: SwitchBoard;
  private readonly roomLights: Map<string, RoomLight>;
  /** The tool in hand, drawn over the world. */
  private readonly viewModel = new ViewModel();
  private readonly flashlight: THREE.SpotLight;
  private readonly submitDialog: SubmitDialog;
  private readonly reportScreen: ReportScreen;
  private readonly briefingScreen: BriefingScreen;
  readonly briefing: Briefing;
  private readonly inspectables: Inspectable[];
  /** The defects seeded this run (after any claimed fixes). */
  readonly defects: ActiveDefect[];
  /** On a re-inspection, what really happened to each claimed fix; empty on a first visit. */
  readonly claims: ClaimResult[];
  /** What each item really has wrong with it, in level order. */
  readonly truth: ItemTruth[];
  /** The level with items at their seeded positions; tools measure this one. */
  private readonly placed: LevelDef;
  private readonly contractor: Contractor;
  private readonly npc: NpcFigure;
  private readonly dialoguePanel: DialoguePanel;
  /** The seeded bribe; null when the contractor plays it straight this run. */
  readonly bribe: BribeOffer | null;
  /** The item the contractor steers you away from. */
  private readonly deflectName: string;
  /** Dialogue flags; they outlive each conversation (see `FLAGS`). */
  private flags: ReadonlySet<string> = new Set();
  /** The conversation in progress, if any. */
  private talk: DialogueState | null = null;
  /** The "waves you over" toast has been shown. */
  private nudged = false;
  private result: ReportScore | null = null;
  private readonly timer = new THREE.Timer();
  private readonly steps = new StepCadence();
  private readonly stats = new FrameStats();
  private readonly resolution = new AdaptiveResolution(window.devicePixelRatio);
  /** The graphics chip's name, for the debug readout (software rendering shows up here). */
  private gpu = '';
  private state: GameState = 'title';
  private tool: ToolId | null = null;

  constructor(
    container: HTMLElement,
    private readonly level: LevelDef,
    private readonly opts: GameOptions,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.resolution.ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // The world and the held tool are drawn in two passes each frame (see `frame`).
    this.renderer.autoClear = false;
    // Counted per frame rather than per pass, so the debug readout includes the held tool.
    this.renderer.info.autoReset = false;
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
    this.flashlight = new THREE.SpotLight(0xfff6e0, 0, 10, 0.32, 0.45, 1.5);
    this.flashlight.position.set(0.12, -0.08, 0);
    this.flashlight.target.position.set(0, 0, -1);
    this.camera.add(this.flashlight, this.flashlight.target);

    const contractor = contractorFor(level.id);
    if (!contractor) throw new Error(`no contractor for site "${level.id}"`);
    this.contractor = contractor;
    const revisit = opts.revisit ?? null;
    const run = { site: level.id, seed: opts.seed, difficulty: opts.difficulty };
    const house = houseFor(level, run, revisit, contractor.honesty);
    this.defects = house.defects;
    this.claims = house.claims;
    const built = buildLevel(level, { debug: opts.debug ?? false, overrides: defectOverrides(this.defects) });
    this.inspectables = built.inspectables;
    for (const i of built.inspectables) if (i.access) this.doors.add(i.id, i.access);
    this.placed = built.level;
    this.roomLights = built.roomLights;
    this.switches = new SwitchBoard(
      built.inspectables.flatMap((i) =>
        i.state.kind === 'switch'
          ? [{ id: i.id, room: switchedRoom(built.level, i.def, i.state), connected: i.state.props.connected }]
          : [],
      ),
    );
    this.truth = built.inspectables.map((i) => ({ id: i.id, violations: violationsOf(built.level, i.def, i.state) }));
    this.scene.add(built.root);

    const defective = new Set(this.truth.filter((t) => t.violations.length > 0).map((t) => t.id));
    // A follow-up visit rolls the contractor's envelope and deflection afresh.
    const rollSeed = rollSeedFor(opts.seed, revisit);
    this.bribe = rollBribe(rollSeed, defective.size, contractor.greed);
    const deflectId = rollDeflection(rollSeed, this.truth.map((t) => t.id), defective, contractor.honesty);
    const deflect = built.inspectables.find((i) => i.id === deflectId)?.def.name ?? 'paperwork';
    this.deflectName = deflect.charAt(0).toLowerCase() + deflect.slice(1);
    this.npc = new NpcFigure(contractor.look, level.contractor);
    this.scene.add(this.npc.object);

    this.player = new FirstPersonController(this.camera, document.body, this.input, built.colliders, level.spawn);
    this.interaction = new Interaction(built.inspectables, built.walls, {
      box: npcHitbox(level.contractor),
      figure: this.npc,
    });
    this.hud = new Hud(container);
    this.clipboard = new Clipboard(built.inspectables.map((i) => ({ id: i.id, trade: FIXTURE_TRADE[i.def.fixture] })));
    this.clipboardPanel = new ClipboardPanel(container);
    this.dialoguePanel = new DialoguePanel(container);
    this.submitDialog = new SubmitDialog(container);
    this.reportScreen = new ReportScreen(container);
    const names = new Map(level.inspectables.map((d) => [d.id, d.name]));
    this.briefing = buildBriefing(level, opts.seed, opts.difficulty, {
      visit: visitOf(revisit),
      recheck: this.claims.map((c) => names.get(c.itemId) ?? c.itemId),
    });
    this.briefingScreen = new BriefingScreen(container);
    this.updateProgress();
    if (opts.debug) {
      this.hud.setDebugTruth(this.debugTruthLines());
      this.gpu = gpuName(this.renderer.getContext());
    }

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
    // Compile every shader now (hidden things too, like the burner flame), not the first time each one is seen.
    this.renderer.compile(this.scene, this.camera);
    this.viewModel.precompile(this.renderer, this.camera);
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

  /** Dialogue flags so far (exposed for debugging). */
  get dialogueFlags(): ReadonlySet<string> {
    return this.flags;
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
    const elapsed = this.timer.getDelta();
    const dt = Math.min(elapsed, MAX_DT);
    const walking = this.state === 'inspecting' && this.player.controls.isLocked;
    if (walking) {
      this.player.update(dt);
      const { distance, gait } = this.player.lastMove;
      if (this.steps.advance(distance, gait)) this.opts.sfx.play('step', { volume: STEP_VOLUME[gait] });
      this.updateInteraction();
    }
    this.doors.update(dt);
    this.viewModel.update(dt, walking ? this.player.lastMove : null);
    this.viewModel.visible = HANDS_STATES.has(this.state);
    this.renderer.info.reset();
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.viewModel.render(this.renderer, this.camera);
    const ratio = this.resolution.sample(elapsed * 1000);
    // Resizes the canvas, so it takes effect from the next frame.
    if (ratio !== null) this.renderer.setPixelRatio(ratio);
    if (this.opts.debug) this.updateStats(elapsed * 1000);
  }

  private updateStats(ms: number): void {
    const avg = this.stats.add(ms);
    if (!avg) return;
    const { render, programs } = this.renderer.info;
    this.hud.setStats([
      `${avg.fps.toFixed(0)} fps · ${avg.frameMs.toFixed(1)} ms`,
      `${render.calls} draw calls · ${render.triangles} triangles · ${programs?.length ?? 0} shaders`,
      `pixel ratio ${this.renderer.getPixelRatio()}`,
      this.gpu,
    ]);
  }

  private updateInteraction(): void {
    this.updateToolSelection();
    const hover = this.interaction.update(this.camera);
    const target = hover?.kind === 'item' ? hover.item : null;
    const toolName = this.tool ? TOOLS[this.tool].name : null;
    if (hover?.kind === 'npc') {
      this.hud.setTarget(this.contractor.name, { action: TALK });
    } else {
      const tag = target ? this.clipboard.get(target.id) : undefined;
      this.hud.setTarget(target?.def.name ?? null, {
        tag: tag ? tagLabel(tag) : null,
        toolName,
        trade: target ? FIXTURE_TRADE[target.def.fixture] : null,
        access: target
          ? (switchPrompt(target.state) ?? accessPrompt(target.def.fixture, this.access.isOpen(target.id)))
          : null,
      });
    }
    // Always consume presses so one aimed at nothing doesn't fire later on the next hover.
    const use = this.input.consumePress('Mouse0');
    const inspect = this.input.consumePress('KeyE');
    const talk = this.input.consumePress('KeyT');
    const submit = this.input.consumePress('KeyR');
    const brief = this.input.consumePress('KeyB');
    const open = this.input.consumePress('KeyF');
    if (this.input.consumePress('KeyM')) this.toggleSound();
    if (use && this.tool) {
      if (hover?.kind === 'npc') this.useToolOnContractor(this.tool);
      else this.useToolOn(this.tool, target, hover?.kind === 'item' ? hover.distance : 0);
    }
    if (open) this.toggleAccess(target);
    if (hover?.kind === 'npc' && (talk || inspect)) this.openDialogue();
    else if (inspect && target) this.openClipboard(target);
    else if (talk) this.hud.toast(`Walk up to ${this.contractor.name} and aim at them to talk.`);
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
    // Always in the scene, so switching it on doesn't recompile every shader.
    this.flashlight.intensity = tool === 'flashlight' ? FLASHLIGHT_INTENSITY : 0;
    this.hud.setTool(tool);
    this.viewModel.equip(tool);
  }

  /** F: opens or closes the aimed fixture's door or cover, or flips a switch. */
  private toggleAccess(target: Inspectable | null): void {
    if (!target) return;
    if (this.switches.has(target.id)) return this.flipSwitch(target);
    const kind = target.def.fixture;
    if (!hasAccess(kind)) {
      this.opts.sfx.play('nope');
      this.hud.toast(`Nothing to open on the ${target.def.name.toLowerCase()}.`);
      return;
    }
    const open = this.access.toggle(target.id);
    this.doors.set(target.id, open);
    this.opts.sfx.play(kind === 'water-heater' ? 'cover' : open ? 'door-open' : 'door-close');
    if (open) this.hud.toast(`${target.def.name}: ${ACCESS[kind]?.noun} ${ACCESS[kind]?.openWord}`);
  }

  /** Flips the switch's lever; the room light follows only if the switch is connected. */
  private flipSwitch(target: Inspectable): void {
    const r = this.switches.flip(target.id);
    setToggle(target.object, r.up);
    this.opts.sfx.play('switch');
    const room = target.state.kind === 'switch' ? switchedRoom(this.placed, target.def, target.state) : null;
    const lamp = room ? this.roomLights.get(room) : undefined;
    if (lamp && r.lightOn !== null) setRoomLight(lamp, r.lightOn);
    if (r.lightOn === null) {
      if (r.worked) this.opts.sfx.play('disposal');
      else this.hud.toast(`${target.def.name}: nothing happens.`);
    } else if (!r.worked) {
      this.hud.toast(`${target.def.name}: click. The light doesn't change.`);
    }
  }

  /** `distance` is how far the aimed item is, in meters (the tape's blade reaches for it). */
  private useToolOn(tool: ToolId, target: Inspectable | null, distance: number): void {
    const name = TOOLS[tool].name;
    if (!target) {
      // The flashlight is useful on its own; the others need something to measure.
      if (tool === 'flashlight') {
        this.viewModel.play({ kind: 'ok' });
        return this.opts.sfx.play('tool-flashlight');
      }
      this.viewModel.play({ kind: 'nope' });
      this.opts.sfx.play('nope');
      this.hud.toast(`Aim at a fixture to use the ${name.toLowerCase()}.`);
      return;
    }
    const open = this.access.isOpen(target.id);
    const result = useTool(tool, { def: target.def, state: target.state, level: this.placed, open });
    if (!result.ok) {
      this.viewModel.play({ kind: 'nope' });
      this.opts.sfx.play('nope');
      this.hud.toast(result.message);
      return;
    }
    this.viewModel.play({
      kind: 'ok',
      blade: bladeLength(distance),
      ...(target.state.kind === 'outlet' ? { lights: testerLights(target.state.props.wiring) } : {}),
    });
    if (tool === 'moisture' && 'moisturePct' in target.state.props) this.opts.sfx.moisture(target.state.props.moisturePct);
    else this.opts.sfx.play(`tool-${tool}`);
    this.readings.record(target.id, result.reading);
    this.hud.toastReading(`${name} · ${target.def.name}`, result.reading.lines);
  }

  private useToolOnContractor(tool: ToolId): void {
    if (tool === 'flashlight') {
      this.viewModel.play({ kind: 'ok' });
      return this.opts.sfx.play('tool-flashlight');
    }
    this.viewModel.play({ kind: 'nope' });
    this.opts.sfx.play('nope');
    const line = 'Do NOT point that at me.';
    this.say(line);
    this.hud.toast(`${this.contractor.name}: “${line}”`);
  }

  private dialogueContext(): DialogueContext {
    const s = this.clipboard.summary();
    return {
      defectCount: this.truth.filter((t) => t.violations.length > 0).length,
      tagged: s.tagged,
      total: s.total,
      bribe: this.bribe,
      reinspection: this.claims.length > 0,
      vars: {
        name: this.contractor.name,
        company: this.contractor.company,
        deflect: this.deflectName,
        amount: `$${this.bribe?.amount ?? 0}`,
        claims: String(this.claims.length),
      },
    };
  }

  private openDialogue(): void {
    this.state = 'dialogue';
    this.hud.setTarget(null);
    this.player.controls.unlock();
    this.opts.sfx.play('click');
    // The contractor turns to face you.
    this.npc.setYaw(yawToward(this.level.contractor.pos, { x: this.camera.position.x, z: this.camera.position.z }));
    const ctx = this.dialogueContext();
    this.talk = start(this.contractor.tree, ctx, this.flags);
    const first = view(this.contractor.tree, this.talk, ctx)!;
    this.say(first.text);
    this.dialoguePanel.open({
      speaker: this.contractor.name,
      company: this.contractor.company,
      view: first,
      onChoose: (i) => this.reply(i),
      onClose: () => this.closeDialogue(),
    });
  }

  private reply(index: number): void {
    if (!this.talk) return;
    const ctx = this.dialogueContext();
    const had = this.talk.flags.has(FLAGS.bribeAccepted);
    this.talk = choose(this.contractor.tree, this.talk, ctx, index);
    // Ka-ching the moment the envelope changes hands.
    this.opts.sfx.play(!had && this.talk.flags.has(FLAGS.bribeAccepted) ? 'cash' : 'click');
    const next = view(this.contractor.tree, this.talk, ctx);
    if (next) {
      this.say(next.text);
      this.dialoguePanel.show(next);
    } else {
      this.dialoguePanel.close();
    }
  }

  /** The contractor mumbles a line in their voice. */
  private say(text: string): void {
    this.opts.sfx.speak(mumble(text, this.contractor.voice), this.contractor.voice);
  }

  /** Keeps what the conversation changed (walking away with Esc keeps it too). */
  private closeDialogue(): void {
    const before = this.flags;
    if (this.talk) this.flags = this.talk.flags;
    this.talk = null;
    this.opts.sfx.hush();
    const had = before.has(FLAGS.bribeAccepted);
    const has = this.flags.has(FLAGS.bribeAccepted);
    if (!had && has) {
      this.hud.toast(`You pocketed $${this.bribe?.amount ?? 0}. The report has to say PASS now.`, 3500);
    } else if (had && !has) {
      this.opts.sfx.play('paper');
      this.hud.toast('You handed the envelope back.');
    }
    this.resumeInspecting();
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
      observations: [
        ...(this.claims.some((c) => c.itemId === target.id)
          ? [`Cited last visit. ${this.contractor.name} says it's fixed.`]
          : []),
        ...observe(target.state, this.access.isOpen(target.id), this.switches.wasFlipped(target.id)),
      ],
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
    // Late in the run, a contractor with an envelope makes their move.
    const s = this.clipboard.summary();
    if (!this.nudged && bribeReady(this.bribe, this.flags, s.tagged, s.total)) {
      this.nudged = true;
      this.say('Psst. Hey.');
      this.hud.toast(`${this.contractor.name} waves you over. (T to talk)`, 3500);
    }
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
      bribe:
        this.bribe && this.flags.has(FLAGS.bribeAccepted)
          ? { amount: this.bribe.amount, from: this.contractor.name }
          : null,
      onVerdict: (v) => this.submitReport(v),
      onCancel: () => this.resumeInspecting(),
    });
  }

  /** Locks the clipboard, scores it against the truth, and shows the report. Public for debug scripts. */
  submitReport(verdict: Verdict): ReportScore {
    if (this.result) return this.result;
    const bribe =
      this.bribe && this.flags.has(FLAGS.bribeOffered)
        ? { amount: this.bribe.amount, accepted: this.flags.has(FLAGS.bribeAccepted) }
        : null;
    // Scores first: it refuses a FAIL while the envelope is kept, before anything is locked.
    this.result = scoreReport(this.truth, new Map(this.clipboard.entries()), verdict, bribe);
    this.clipboard.lock();
    this.state = 'report';
    this.setTool(null);
    this.interaction.clear();
    this.hud.setTarget(null);
    this.hud.setVisible(false);
    this.overlay.hide();
    if (this.player.controls.isLocked) this.player.controls.unlock();
    this.opts.sfx.play('stamp');
    this.opts.sfx.playJingle(this.result.grade);
    // Filed as soon as it's scored, so leaving the report any way can't dodge a bad grade.
    const career = this.opts.career;
    const careerLines = career ? career.file(this.result) : null;
    this.reportScreen.show({
      score: this.result,
      names: new Map(this.inspectables.map((i) => [i.id, i.def.name])),
      trades: new Map(this.inspectables.map((i) => [i.id, FIXTURE_TRADE[i.def.fixture]])),
      seed: this.opts.seed,
      difficulty: this.opts.difficulty,
      contractor: { name: this.contractor.name, excuse: (v) => excuseFor(this.contractor, v) },
      claims: new Map(this.claims.map((c) => [c.itemId, c])),
      onReplay: () => this.opts.onRestart(this.opts.seed),
      onNew: () => this.opts.onRestart(null),
      onTitle: () => this.opts.onTitle(),
      ...(career ? { career: { lines: careerLines, onOffice: career.onOffice } } : {}),
    });
    return this.result;
  }

  private debugTruthLines(): string[] {
    const names = new Map(this.inspectables.map((i) => [i.id, i.def.name]));
    const lines = this.truth
      .filter((t) => t.violations.length > 0)
      .map((t) => `${names.get(t.id) ?? t.id}: ${t.violations.join(', ')}`);
    if (!lines.length) lines.push('(clean house)');
    const b = this.bribe;
    lines.push(b ? `Bribe: $${b.amount} at ${Math.round(b.atProgress * 100)}% tagged` : 'Bribe: none');
    lines.push(`Deflects from: ${this.deflectName}`);
    for (const c of this.claims) {
      const what = c.outcome === 'botched' ? `botched (${c.before} → ${c.after})` : c.outcome;
      lines.push(`Claimed fix, ${names.get(c.itemId) ?? c.itemId}: ${what}`);
    }
    return lines;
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

function gpuName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}
