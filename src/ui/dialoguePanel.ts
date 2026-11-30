// The conversation panel: the contractor's line and numbered replies. Number keys or clicks choose; Esc walks away.
import type { DialogueView } from '../dialogue/types';

export interface DialogueRequest {
  speaker: string;
  company: string;
  view: DialogueView;
  /** The player picked reply `index` (0-based). The Game answers with `show` or `close`. */
  onChoose: (index: number) => void;
  /** Called once whenever the panel closes, whatever closed it. */
  onClose: () => void;
}

export class DialoguePanel {
  private readonly backdrop: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private req: DialogueRequest | null = null;

  constructor(parent: HTMLElement) {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'clipboard-backdrop';
    this.backdrop.hidden = true;
    this.panel = document.createElement('div');
    this.panel.className = 'clipboard dialogue';
    this.backdrop.appendChild(this.panel);
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
    parent.appendChild(this.backdrop);
  }

  get isOpen(): boolean {
    return this.req !== null;
  }

  open(req: DialogueRequest): void {
    if (this.req) this.close();
    this.req = req;
    this.render();
    this.backdrop.hidden = false;
    window.addEventListener('keydown', this.onKey, true);
  }

  /** Shows the next line of the same conversation. */
  show(view: DialogueView): void {
    if (!this.req) return;
    this.req = { ...this.req, view };
    this.render();
  }

  close(): void {
    const req = this.req;
    if (!req) return;
    this.req = null;
    window.removeEventListener('keydown', this.onKey, true);
    this.backdrop.hidden = true;
    req.onClose();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.code === 'Escape' || e.code === 'KeyT') {
      this.close();
    } else {
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
      const i = digit === undefined ? -1 : Number(digit) - 1;
      if (!this.req || i < 0 || i >= this.req.view.choices.length) return;
      this.req.onChoose(i);
    }
    e.preventDefault();
  };

  private render(): void {
    const req = this.req!;
    const head = el('header', 'clipboard-head');
    head.append(el('h2', '', req.speaker), el('span', 'trade-badge dialogue-company', req.company));
    const line = el('p', 'dialogue-line', `“${req.view.text}”`);
    const list = el('ol', 'clipboard-options');
    req.view.choices.forEach((text, i) => {
      const li = el('li', 'option');
      li.append(el('kbd', '', String(i + 1)), el('div', 'option-title', text));
      li.addEventListener('mouseenter', () => li.classList.add('selected'));
      li.addEventListener('mouseleave', () => li.classList.remove('selected'));
      li.addEventListener('click', () => this.req?.onChoose(i));
      list.append(li);
    });
    const foot = el('footer', 'clipboard-foot');
    foot.innerHTML = '<span><kbd>1</kbd>–<kbd>9</kbd> reply</span><span><kbd>Esc</kbd> walk away</span>';
    this.panel.replaceChildren(head, line, list, foot);
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}
