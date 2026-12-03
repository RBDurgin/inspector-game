// Sound effects synthesized with WebAudio: no asset files. Thin by design; the timing logic (footsteps, jingles)
// is pure and tested elsewhere.
import type { Grade } from '../scoring/scoring';
import type { ToolId } from '../inspection/tools/types';
import { GRADE_JINGLES, noteHz } from './jingles';
import { moistureHz, type Blip, type Voice } from './voice';

export type SfxId =
  | 'step'
  | 'equip'
  | 'holster'
  | 'nope'
  | 'paper'
  | 'tag'
  | 'tag-ok'
  | 'stamp'
  | 'click'
  | 'cash'
  | 'door-open'
  | 'door-close'
  | 'cover'
  | 'switch'
  | 'disposal'
  | `tool-${ToolId}`;

const MUTE_KEY = 'gc-game.muted';
const MASTER_GAIN = 0.5;

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted: boolean;
  /** The oscillators of the line being mumbled, so the next line (or walking away) can cut it off. */
  private voiceNodes: OscillatorNode[] = [];

  constructor() {
    this.muted = readMuted();
  }

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    writeMuted(muted);
    if (this.master) this.master.gain.value = muted ? 0 : MASTER_GAIN;
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /**
   * Creates or resumes the AudioContext. Browsers only allow this during a user gesture, so call it from a
   * click or key handler (the title's start button does); `play` also calls it, so a later gesture works too.
   */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext as typeof AudioContext | undefined;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : MASTER_GAIN;
      this.master.connect(this.ctx.destination);
      this.noise = makeNoise(this.ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  play(id: SfxId, opts: { volume?: number } = {}): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const v = opts.volume ?? 1;
    const t = ctx.currentTime;
    switch (id) {
      case 'step':
        // A soft heel thud: low-passed noise, slightly varied so steps don't sound like a metronome.
        this.noiseBurst(t, 0.09, { type: 'lowpass', freq: 380 + Math.random() * 180, q: 0.8 }, 0.55 * v);
        this.tone(t, 70 + Math.random() * 15, 0.06, 'sine', 0.25 * v);
        break;
      case 'equip':
        this.tone(t, 900, 0.03, 'square', 0.12 * v);
        this.tone(t + 0.045, 1300, 0.03, 'square', 0.1 * v);
        break;
      case 'holster':
        this.tone(t, 700, 0.03, 'square', 0.1 * v);
        this.tone(t + 0.045, 450, 0.04, 'square', 0.1 * v);
        break;
      case 'nope':
        this.tone(t, 140, 0.16, 'sawtooth', 0.12 * v);
        break;
      case 'paper':
        this.noiseBurst(t, 0.18, { type: 'highpass', freq: 2500, q: 0.5 }, 0.3 * v, 0.06);
        break;
      case 'tag':
        // Pen scratch: two quick bandpassed strokes.
        this.noiseBurst(t, 0.07, { type: 'bandpass', freq: 3200, q: 4 }, 0.45 * v);
        this.noiseBurst(t + 0.09, 0.09, { type: 'bandpass', freq: 2600, q: 4 }, 0.45 * v);
        break;
      case 'tag-ok':
        this.noiseBurst(t, 0.05, { type: 'bandpass', freq: 2800, q: 4 }, 0.4 * v);
        this.tone(t + 0.06, 1047, 0.12, 'triangle', 0.15 * v);
        break;
      case 'stamp':
        this.tone(t, 90, 0.18, 'sine', 0.6 * v, 40);
        this.noiseBurst(t, 0.12, { type: 'lowpass', freq: 900, q: 0.7 }, 0.6 * v);
        break;
      case 'click':
        this.tone(t, 1500, 0.02, 'square', 0.08 * v);
        break;
      case 'cash':
        // A cash register: the drawer thunks open, the bell rings, a few coins settle.
        this.noiseBurst(t, 0.1, { type: 'lowpass', freq: 700, q: 0.8 }, 0.5 * v);
        this.tone(t, 160, 0.09, 'triangle', 0.3 * v, 90);
        this.tone(t + 0.08, 2093, 0.7, 'sine', 0.18 * v);
        this.tone(t + 0.08, 2637, 0.55, 'sine', 0.1 * v);
        this.tone(t + 0.08, 4186, 0.25, 'sine', 0.05 * v);
        for (const [dt, hz] of [[0.3, 5200], [0.37, 6100], [0.46, 5600]] as const) {
          this.noiseBurst(t + dt, 0.025, { type: 'bandpass', freq: hz, q: 8 }, 0.25 * v);
        }
        break;
      case 'door-open':
        // The latch lets go, then a short hinge creak.
        this.tone(t, 1800, 0.015, 'square', 0.07 * v);
        this.tone(t + 0.03, 420, 0.3, 'sawtooth', 0.04 * v, 610);
        this.noiseBurst(t + 0.03, 0.25, { type: 'bandpass', freq: 1400, q: 6 }, 0.12 * v, 0.05);
        break;
      case 'door-close':
        // A soft wooden thunk and the latch catching.
        this.tone(t + 0.12, 110, 0.12, 'sine', 0.4 * v, 70);
        this.noiseBurst(t + 0.12, 0.07, { type: 'lowpass', freq: 800, q: 0.7 }, 0.4 * v);
        this.tone(t + 0.16, 2200, 0.015, 'square', 0.06 * v);
        break;
      case 'cover':
        // Sheet metal scraping against the tank.
        this.sweep(t, 0.22, 2600, 1300, 0.22 * v);
        this.tone(t + 0.2, 340, 0.08, 'triangle', 0.12 * v);
        break;
      case 'switch':
        // A toggle's snap: a sharp tick and a little body behind it.
        this.noiseBurst(t, 0.012, { type: 'highpass', freq: 3000, q: 0.7 }, 0.35 * v);
        this.tone(t, 900, 0.03, 'triangle', 0.12 * v, 500);
        break;
      case 'disposal':
        // A motor spinning up and grinding for a moment.
        this.tone(t + 0.05, 60, 0.9, 'sawtooth', 0.07 * v, 120);
        this.noiseBurst(t + 0.1, 0.8, { type: 'lowpass', freq: 500, q: 1.5 }, 0.2 * v, 0.1);
        break;
      case 'tool-tape':
        // The blade zipping out, then the snap back.
        this.sweep(t, 0.28, 900, 4200, 0.3 * v);
        this.tone(t + 0.32, 2200, 0.025, 'square', 0.1 * v);
        break;
      case 'tool-tester':
        this.tone(t, 2000, 0.06, 'square', 0.08 * v);
        this.tone(t + 0.09, 2000, 0.06, 'square', 0.08 * v);
        break;
      case 'tool-level':
        // A bubble settling: a soft wooden tock.
        this.tone(t, 620, 0.12, 'sine', 0.3 * v, 480);
        break;
      case 'tool-flashlight':
        this.tone(t, 2400, 0.015, 'square', 0.1 * v);
        this.noiseBurst(t, 0.03, { type: 'highpass', freq: 4000, q: 0.7 }, 0.2 * v);
        break;
      case 'tool-moisture':
        // Without a reading (nothing to measure), a mid beep; `moisture(pct)` plays the real thing.
        this.moistureBeep(t, 15, v);
        break;
    }
  }

  /** The moisture meter on a reading: the pins bite, then two beeps whose pitch climbs with the moisture. */
  moisture(pct: number, opts: { volume?: number } = {}): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    this.moistureBeep(ctx.currentTime, pct, opts.volume ?? 1);
  }

  /** Mumbles a line in a voice (see `voice.ts`), cutting off any line still playing. */
  speak(blips: readonly Blip[], voice: Voice): void {
    this.hush();
    if (this.muted || blips.length === 0) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.05;
    // Buzzy waves are louder to the ear; keep every voice at about the same level.
    const vol = voice.wave === 'triangle' ? 0.16 : voice.wave === 'square' ? 0.06 : 0.07;
    this.voiceNodes = blips.map((b) => this.tone(t + b.at, b.hz, b.dur, voice.wave, vol, b.hz * 0.94));
  }

  /** Stops the line being mumbled, if any. */
  hush(): void {
    const ctx = this.ctx;
    for (const osc of this.voiceNodes) {
      try {
        osc.stop(ctx ? ctx.currentTime + 0.01 : 0);
      } catch {
        // already stopped
      }
    }
    this.voiceNodes = [];
  }

  /** The report's tune for a grade. */
  playJingle(grade: Grade): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.25; // after the stamp
    for (const n of GRADE_JINGLES[grade]) this.tone(t + n.at, noteHz(n.semi), n.dur, 'triangle', 0.22);
  }

  private moistureBeep(t: number, pct: number, v: number): void {
    const hz = moistureHz(pct);
    this.noiseBurst(t, 0.04, { type: 'bandpass', freq: 1200, q: 2 }, 0.3 * v);
    this.tone(t + 0.13, hz, 0.07, 'sine', 0.13 * v);
    this.tone(t + 0.24, hz, 0.1, 'sine', 0.13 * v);
  }

  private tone(t: number, hz: number, dur: number, type: OscillatorType, vol: number, endHz?: number): OscillatorNode {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, t);
    if (endHz !== undefined) osc.frequency.exponentialRampToValueAtTime(endHz, t + dur);
    const g = envelope(ctx, t, dur, vol);
    osc.connect(g).connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    return osc;
  }

  private noiseBurst(
    t: number,
    dur: number,
    filter: { type: BiquadFilterType; freq: number; q: number },
    vol: number,
    attack = 0.003,
  ): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = filter.type;
    f.frequency.value = filter.freq;
    f.Q.value = filter.q;
    const g = envelope(ctx, t, dur, vol, attack);
    src.connect(f).connect(g).connect(this.master!);
    // Random offsets keep repeated bursts from sounding identical.
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private sweep(t: number, dur: number, fromHz: number, toHz: number, vol: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(fromHz, t);
    f.frequency.exponentialRampToValueAtTime(toHz, t + dur);
    const g = envelope(ctx, t, dur, vol, 0.02);
    src.connect(f).connect(g).connect(this.master!);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }
}

/** A gain node that fades in over `attack` and decays exponentially to silence by `t + dur`. */
function envelope(ctx: AudioContext, t: number, dur: number, vol: number, attack = 0.003): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  return g;
}

/** One second of white noise, shared by every noise-based effect. */
function makeNoise(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

// localStorage can be missing or throw (private windows, blocked storage); sound then just isn't remembered.
function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
}
