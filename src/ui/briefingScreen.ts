// The work order: address, permit, scope, what's in each room, the contractor's note, and how scoring works.
import { TRADE_NAMES } from '../data/codebook';
import type { Briefing } from '../inspection/briefing';

export interface BriefingRequest {
  briefing: Briefing;
  /** Button text: "Start inspection" before the run, "Back to work" when reopened. */
  startLabel: string;
  /** Called from a click or key press, so it may request pointer lock. */
  onStart: () => void;
}

export class BriefingScreen {
  private readonly backdrop: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private req: BriefingRequest | null = null;

  constructor(parent: HTMLElement) {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'clipboard-backdrop briefing-backdrop';
    this.backdrop.hidden = true;
    this.panel = document.createElement('div');
    this.panel.className = 'clipboard briefing';
    this.backdrop.appendChild(this.panel);
    parent.appendChild(this.backdrop);
  }

  get isOpen(): boolean {
    return this.req !== null;
  }

  open(req: BriefingRequest): void {
    this.req = req;
    this.render(req);
    this.backdrop.hidden = false;
    this.panel.scrollTop = 0;
    window.addEventListener('keydown', this.onKey, true);
  }

  private start(): void {
    const req = this.req;
    if (!req) return;
    this.req = null;
    window.removeEventListener('keydown', this.onKey, true);
    this.backdrop.hidden = true;
    req.onStart();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.code !== 'Enter' && e.code !== 'Space' && e.code !== 'KeyB' && e.code !== 'Escape') return;
    e.preventDefault();
    // Escape can't re-grab the pointer; the game falls back to its pause screen if the lock is refused.
    this.start();
  };

  private render({ briefing: b, startLabel }: BriefingRequest): void {
    this.panel.replaceChildren();
    const head = el('div', 'clipboard-head');
    head.append(el('h2', '', 'Work order'), el('span', 'briefing-permit', `Permit ${b.permit}`));
    const addr = el('p', 'briefing-address', b.address);
    const meta = el('p', 'clipboard-status', `Contractor: ${b.contractor} · seed ${b.seed} · ${b.difficulty}`);
    const scope = el('p', 'briefing-scope', b.scope);
    const recheck: HTMLElement[] = [];
    if (b.visit > 1) {
      const list = el('ul', 'briefing-recheck');
      for (const name of b.recheck) list.append(el('li', '', name));
      recheck.push(
        el('h3', '', `Re-inspection · visit ${b.visit}`),
        el('p', 'briefing-scope', 'The contractor says these items, cited last visit, are fixed. Check them, and everything else.'),
        list,
      );
    }

    const table = document.createElement('table');
    table.className = 'briefing-rooms';
    const hr = document.createElement('tr');
    hr.append(el('th', '', 'Room'), ...b.trades.map((t) => el('th', `trade-col trade-text-${t}`, TRADE_NAMES[t])));
    table.append(hr);
    for (const r of b.rooms) {
      const tr = document.createElement('tr');
      tr.append(el('td', '', r.name), ...b.trades.map((t) => el('td', 'trade-col', String(r.counts[t] || '·'))));
      table.append(tr);
    }
    const total = document.createElement('tr');
    total.className = 'briefing-total';
    total.append(el('td', '', `${b.total} items`), ...b.trades.map(() => el('td', 'trade-col', '')));
    table.append(total);

    const note = el('blockquote', 'briefing-note', `“${b.contractorNote}”`);
    const rules = el('ul', 'briefing-scoring');
    for (const line of b.scoring) rules.append(el('li', '', line));

    const start = document.createElement('button');
    start.type = 'button';
    start.className = 'verdict briefing-start';
    const k = el('kbd', '', 'Enter');
    start.append(k, ` ${startLabel}`);
    start.addEventListener('click', () => this.start());
    const buttons = el('div', 'submit-buttons');
    buttons.append(start);

    this.panel.append(
      head,
      addr,
      meta,
      scope,
      ...recheck,
      el('h3', '', 'To inspect'),
      table,
      el('h3', '', 'Note from the contractor'),
      note,
      el('h3', '', 'Scoring'),
      rules,
      el('p', 'muted', 'Tag every item: cite a violation or mark it Looks OK. Then press R to submit PASS or FAIL.'),
      buttons,
    );
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}
