/** In-play HUD: center reticle, "E to inspect" prompt, and a short-lived toast line. */
export class Hud {
  private readonly el: HTMLDivElement;
  private readonly reticle: HTMLDivElement;
  private readonly prompt: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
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
    this.el.append(this.reticle, this.prompt, this.toastEl);
    this.el.hidden = true;
    parent.appendChild(this.el);
  }

  setVisible(on: boolean): void {
    this.el.hidden = !on;
  }

  /** Shows the prompt for the hovered item, or clears it when `name` is null. */
  setTarget(name: string | null): void {
    this.reticle.classList.toggle('active', name !== null);
    const text = name ?? '';
    if (text === this.promptText) return;
    this.promptText = text;
    this.prompt.innerHTML = '';
    if (name !== null) {
      const key = document.createElement('kbd');
      key.textContent = 'E';
      this.prompt.append(key, ` Inspect ${name}`);
    }
  }

  toast(message: string, ms = 2200): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }
}
