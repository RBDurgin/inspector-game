/** In-play HUD: center reticle, "E to inspect" prompt with the item's tag, tag counter, and a toast line. */
export class Hud {
  private readonly el: HTMLDivElement;
  private readonly reticle: HTMLDivElement;
  private readonly prompt: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly progress: HTMLDivElement;
  private toastTimer: number | undefined;
  private promptText = '';

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.reticle = document.createElement('div');
    this.reticle.className = 'reticle';
    this.prompt = document.createElement('div');
    this.prompt.className = 'prompt';
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'toast';
    this.progress = document.createElement('div');
    this.progress.className = 'progress';
    this.el.append(this.reticle, this.prompt, this.toastEl, this.progress);
    this.el.hidden = true;
    parent.appendChild(this.el);
  }

  setVisible(on: boolean): void {
    this.el.hidden = !on;
  }

  /** Shows the prompt for the hovered item (with its tag, if any), or clears it when `name` is null. */
  setTarget(name: string | null, tag: string | null = null): void {
    this.reticle.classList.toggle('active', name !== null);
    const text = name === null ? '' : `${name}\u0000${tag ?? ''}`;
    if (text === this.promptText) return;
    this.promptText = text;
    this.prompt.replaceChildren();
    if (name !== null) {
      const key = document.createElement('kbd');
      key.textContent = 'E';
      this.prompt.append(key, ` Inspect ${name}`);
      if (tag !== null) {
        const badge = document.createElement('span');
        badge.className = 'prompt-tag';
        badge.textContent = tag;
        this.prompt.append(badge);
      }
    }
  }

  /** "Tagged n / total" counter in the corner. */
  setProgress(tagged: number, total: number): void {
    this.progress.textContent = `Clipboard: ${tagged} / ${total} tagged`;
  }

  toast(message: string, ms = 2200): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }
}
