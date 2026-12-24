import { TOOLS } from '../inspection/tools';
import { TOOL_IDS, type ToolId } from '../inspection/tools/types';
import type { Trade } from '../data/codebook';
import { tradeChip } from './tradeChip';

const INSPECT = { key: 'E', verb: 'Inspect' } as const;

/** In-play HUD: reticle, "E to inspect" prompt with the item's tag, tool belt, tag counter, and a toast line. */
export class Hud {
  private readonly el: HTMLDivElement;
  private readonly reticle: HTMLDivElement;
  private readonly prompt: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly progress: HTMLDivElement;
  private readonly slots = new Map<ToolId, HTMLDivElement>();
  private toastTimer: number | undefined;
  private promptText = '';
  private statsBox: HTMLDivElement | null = null;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.reticle = div('reticle');
    this.prompt = div('prompt');
    this.toastEl = div('toast');
    this.progress = div('progress');
    const toolbar = div('toolbar');
    for (const id of TOOL_IDS) {
      const slot = div('tool-slot');
      slot.append(kbd(TOOLS[id].key), TOOLS[id].name);
      this.slots.set(id, slot);
      toolbar.append(slot);
    }
    this.el.append(this.reticle, this.prompt, this.toastEl, this.progress, toolbar);
    this.el.hidden = true;
    parent.appendChild(this.el);
  }

  setVisible(on: boolean): void {
    this.el.hidden = !on;
  }

  /** Highlights the equipped tool's slot (none when holstered). */
  setTool(tool: ToolId | null): void {
    for (const [id, slot] of this.slots) slot.classList.toggle('selected', id === tool);
  }

  /**
   * Shows the prompt for the hovered item (with its tag, and a click hint for the equipped tool), or clears it
   * when `name` is null. `action` is the key and verb, "E Inspect" by default ("T Talk to" for the contractor), and
   * `trade` puts the item's trade chip before its name. `access` adds a second key hint after the name, such as
   * "F Open cabinet".
   */
  setTarget(
    name: string | null,
    opts: {
      tag?: string | null;
      toolName?: string | null;
      action?: { key: string; verb: string };
      trade?: Trade | null;
      access?: { key: string; verb: string } | null;
    } = {},
  ): void {
    const { tag = null, toolName = null, action = INSPECT, trade = null, access = null } = opts;
    this.reticle.classList.toggle('active', name !== null);
    const text =
      name === null
        ? ''
        : [name, tag ?? '', toolName ?? '', action.key, action.verb, trade ?? '', access?.verb ?? ''].join('|');
    if (text === this.promptText) return;
    this.promptText = text;
    this.prompt.replaceChildren();
    if (name === null) return;
    this.prompt.append(kbd(action.key), ` ${action.verb} `);
    if (trade !== null) this.prompt.append(tradeChip(trade));
    this.prompt.append(name);
    if (access !== null) {
      const hint = document.createElement('span');
      hint.className = 'prompt-tool';
      hint.append(kbd(access.key), ` ${access.verb}`);
      this.prompt.append(hint);
    }
    if (toolName !== null) {
      const hint = document.createElement('span');
      hint.className = 'prompt-tool';
      hint.append(kbd('Click'), ` ${toolName}`);
      this.prompt.append(hint);
    }
    if (tag !== null) {
      const badge = document.createElement('span');
      badge.className = 'prompt-tag';
      badge.textContent = tag;
      this.prompt.append(badge);
    }
  }

  /** "Tagged n / total" counter in the corner, with the submit hint. */
  setProgress(tagged: number, total: number): void {
    this.progress.replaceChildren(`Clipboard: ${tagged} / ${total} tagged · `, kbd('R'), ' submit');
  }

  /** `?debug=1`: the seeded truth in the corner. */
  setDebugTruth(lines: readonly string[]): void {
    const box = div('debug-truth');
    box.append(span('toast-title', 'Truth (debug)'), ...lines.map((l) => span('toast-line', l)));
    this.el.append(box);
  }

  /** `?debug=1`: frame rate and renderer counters in the bottom corner. */
  setStats(lines: readonly string[]): void {
    if (!this.statsBox) {
      this.statsBox = div('debug-stats');
      this.el.append(this.statsBox);
    }
    this.statsBox.replaceChildren(...lines.map((l) => span('toast-line', l)));
  }

  toast(message: string, ms = 2200): void {
    this.showToast([document.createTextNode(message)], ms);
  }

  /** A tool reading: a title line and one line per finding. Stays up longer, since there's more to read. */
  toastReading(title: string, lines: readonly string[]): void {
    const nodes = [span('toast-title', title), ...lines.map((l) => span('toast-line', l))];
    this.showToast(nodes, 2500 + lines.length * 1200);
  }

  private showToast(nodes: Node[], ms: number): void {
    this.toastEl.replaceChildren(...nodes);
    this.toastEl.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }
}

function div(className: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = className;
  return d;
}

function span(className: string, text: string): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = className;
  s.textContent = text;
  return s;
}

function kbd(text: string): HTMLElement {
  const k = document.createElement('kbd');
  k.textContent = text;
  return k;
}
