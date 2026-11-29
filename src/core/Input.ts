/** Tracks which keys are held, by `KeyboardEvent.code` (layout-independent: 'KeyW', 'ShiftLeft', ...). */
export class Input {
  private readonly held = new Set<string>();
  private readonly pressed = new Set<string>();

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
    });
    target.addEventListener('keyup', (e) => this.held.delete(e.code));
    target.addEventListener('blur', () => this.clear());
  }

  isDown(...codes: string[]): boolean {
    return codes.some((c) => this.held.has(c));
  }

  /** True once per physical key press (auto-repeat ignored); the press is consumed. */
  consumePress(code: string): boolean {
    return this.pressed.delete(code);
  }

  clear(): void {
    this.held.clear();
    this.pressed.clear();
  }
}
