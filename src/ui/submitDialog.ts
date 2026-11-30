// "Submit report" dialog: the inspector picks PASS or FAIL, or goes back to inspecting.
import type { Verdict } from '../scoring/scoring';

export interface SubmitRequest {
  tagged: number;
  total: number;
  cited: number;
  /** A bribe the inspector is holding: FAIL is off the table until they hand it back. */
  bribe: { amount: number; from: string } | null;
  onVerdict: (v: Verdict) => void;
  /** Called when the dialog closes without a verdict. */
  onCancel: () => void;
}

export class SubmitDialog {
  private readonly backdrop: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private req: SubmitRequest | null = null;

  constructor(parent: HTMLElement) {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'clipboard-backdrop';
    this.backdrop.hidden = true;
    this.panel = document.createElement('div');
    this.panel.className = 'clipboard submit-dialog';
    this.backdrop.appendChild(this.panel);
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.cancel();
    });
    parent.appendChild(this.backdrop);
  }

  get isOpen(): boolean {
    return this.req !== null;
  }

  open(req: SubmitRequest): void {
    this.req = req;
    this.render(req);
    this.backdrop.hidden = false;
    window.addEventListener('keydown', this.onKey, true);
  }

  private finish(): SubmitRequest | null {
    const req = this.req;
    if (!req) return null;
    this.req = null;
    window.removeEventListener('keydown', this.onKey, true);
    this.backdrop.hidden = true;
    return req;
  }

  private choose(v: Verdict): void {
    this.finish()?.onVerdict(v);
  }

  private cancel(): void {
    this.finish()?.onCancel();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    switch (e.code) {
      case 'KeyP':
        this.choose('pass');
        break;
      case 'KeyF':
        if (this.req?.bribe) return;
        this.choose('fail');
        break;
      case 'Escape':
      case 'KeyR':
        this.cancel();
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  private render(req: SubmitRequest): void {
    this.panel.replaceChildren();
    const h = document.createElement('h2');
    h.textContent = 'Submit inspection report';
    const stats = document.createElement('p');
    stats.className = 'clipboard-status';
    stats.textContent = `${req.tagged} of ${req.total} items tagged · ${req.cited} cited`;
    this.panel.append(h, stats);
    const untagged = req.total - req.tagged;
    if (untagged > 0) {
      const warn = document.createElement('p');
      warn.className = 'submit-warn';
      warn.textContent = `${untagged} item${untagged === 1 ? '' : 's'} not tagged. Defects you skip count as missed.`;
      this.panel.append(warn);
    }
    if (req.bribe) {
      const warn = document.createElement('p');
      warn.className = 'submit-warn submit-bribe';
      warn.textContent =
        `You're holding $${req.bribe.amount} from ${req.bribe.from}. It's PASS, or hand the envelope back first.`;
      this.panel.append(warn);
    }
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = 'Tags are final once submitted.';
    const buttons = document.createElement('div');
    buttons.className = 'submit-buttons';
    const fail = button('verdict verdict-fail', 'F', 'FAIL', () => this.choose('fail'));
    fail.disabled = req.bribe !== null;
    buttons.append(
      button('verdict verdict-pass', 'P', 'PASS', () => this.choose('pass')),
      fail,
      button('verdict-cancel', 'Esc', 'Keep inspecting', () => this.cancel()),
    );
    this.panel.append(note, buttons);
  }
}

function button(className: string, key: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  const k = document.createElement('kbd');
  k.textContent = key;
  b.append(k, ` ${label}`);
  b.addEventListener('click', onClick);
  return b;
}
