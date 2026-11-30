// The clipboard: an HTML panel for tagging one inspectable. Mouse and keyboard both work.
import { TRADE_NAMES, type Trade } from '../data/codebook';
import type { Tag } from '../inspection/Clipboard';
import { TOOL_NAMES, type Reading } from '../inspection/tools/types';
import {
  clipboardOptions,
  initialSelection,
  moveSelection,
  optionForKey,
  tagLabel,
  type ClipboardOption,
} from '../inspection/clipboardView';

export interface ClipboardRequest {
  name: string;
  trade: Trade;
  current: Tag | undefined;
  /** What the inspector sees by eye. */
  observations: readonly string[];
  /** Tool readings taken on the item so far, in tool order. */
  readings: readonly Reading[];
  onTag: (tag: Tag) => void;
  onClear: () => void;
  /** Called once whenever the panel closes, whatever closed it. */
  onClose: () => void;
}

export class ClipboardPanel {
  private readonly backdrop: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private req: ClipboardRequest | null = null;
  private options: ClipboardOption[] = [];
  private rows: HTMLElement[] = [];
  private selected = 0;

  constructor(parent: HTMLElement) {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'clipboard-backdrop';
    this.backdrop.hidden = true;
    this.panel = document.createElement('div');
    this.panel.className = 'clipboard';
    this.backdrop.appendChild(this.panel);
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
    parent.appendChild(this.backdrop);
  }

  get isOpen(): boolean {
    return this.req !== null;
  }

  open(req: ClipboardRequest): void {
    if (this.req) this.close();
    this.req = req;
    this.options = clipboardOptions(req.trade);
    this.selected = initialSelection(this.options, req.current);
    this.render(req);
    this.backdrop.hidden = false;
    window.addEventListener('keydown', this.onKey, true);
  }

  close(): void {
    const req = this.req;
    if (!req) return;
    this.req = null;
    window.removeEventListener('keydown', this.onKey, true);
    this.backdrop.hidden = true;
    req.onClose();
  }

  private choose(index: number): void {
    const opt = this.options[index];
    if (!opt || !this.req) return;
    this.req.onTag(opt.tag);
    this.close();
  }

  private clearTag(): void {
    if (!this.req) return;
    this.req.onClear();
    this.close();
  }

  private select(index: number): void {
    this.rows[this.selected]?.classList.remove('selected');
    this.selected = index;
    const row = this.rows[index];
    row?.classList.add('selected');
    row?.scrollIntoView({ block: 'nearest' });
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    // The panel owns the keyboard while open; keep keys away from the game's Input.
    e.stopPropagation();
    const n = this.options.length;
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        this.select(moveSelection(this.selected, -1, n));
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.select(moveSelection(this.selected, 1, n));
        break;
      case 'Enter':
      case 'Space':
        this.choose(this.selected);
        break;
      case 'Backspace':
      case 'Delete':
        this.clearTag();
        break;
      case 'Escape':
      case 'KeyE':
      case 'Tab':
        this.close();
        break;
      default: {
        const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1];
        const i = digit === undefined ? -1 : optionForKey(this.options, digit);
        if (i < 0) return;
        this.choose(i);
      }
    }
    e.preventDefault();
  };

  private render(req: ClipboardRequest): void {
    this.panel.replaceChildren();

    const head = el('header', 'clipboard-head');
    head.append(el('h2', '', req.name), el('span', `trade-badge trade-${req.trade}`, TRADE_NAMES[req.trade]));
    const status = el('p', 'clipboard-status', `Current: ${tagLabel(req.current)}`);

    const readings = el('section', 'clipboard-readings');
    readings.append(el('h3', '', 'Readings'));
    const groups: { label: string; lines: readonly string[] }[] = [];
    if (req.observations.length > 0) groups.push({ label: 'By eye', lines: req.observations });
    for (const r of req.readings) groups.push({ label: TOOL_NAMES[r.tool], lines: r.lines });
    const dl = el('dl', '');
    for (const g of groups) {
      dl.append(el('dt', '', g.label));
      for (const line of g.lines) dl.append(el('dd', '', line));
    }
    readings.append(dl);
    if (req.readings.length === 0) readings.append(el('p', 'muted', 'No tool readings yet. Aim a tool (1–5) and click.'));

    const list = el('ol', 'clipboard-options');
    this.rows = this.options.map((opt, i) => {
      const li = el('li', opt.violation ? 'option' : 'option option-ok');
      li.append(el('kbd', '', opt.key ?? ''));
      const body = el('div', 'option-body');
      if (opt.violation) {
        const title = el('div', 'option-title');
        title.append(el('span', 'option-section', opt.violation.section), ` ${opt.violation.title}`);
        body.append(title, el('div', 'option-desc', opt.violation.description));
      } else {
        body.append(el('div', 'option-title', 'Looks OK'), el('div', 'option-desc', 'No violations found.'));
      }
      li.append(body);
      li.addEventListener('mouseenter', () => this.select(i));
      li.addEventListener('click', () => this.choose(i));
      return li;
    });
    list.append(...this.rows);

    const foot = el('footer', 'clipboard-foot');
    foot.innerHTML =
      '<span><kbd>↑</kbd><kbd>↓</kbd> choose · <kbd>Enter</kbd> tag · <kbd>0</kbd>–<kbd>9</kbd> quick tag</span>' +
      '<span><kbd>Backspace</kbd> clear · <kbd>E</kbd> close</span>';

    this.panel.append(head, status, readings, list, foot);
    this.select(this.selected);
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}
