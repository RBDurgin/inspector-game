/**
 * Tracks which keys are held, by `KeyboardEvent.code` (layout-independent: 'KeyW', 'ShiftLeft', ...).
 * Mouse buttons count as keys named `Mouse0` (left), `Mouse1`, `Mouse2`.
 */
export class Input {
  private readonly held = new Set<string>();
  private readonly pressed = new Set<string>();

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
    });
    target.addEventListener('keyup', (e) => this.held.delete(e.code));
    target.addEventListener('mousedown', (e) => {
      const code = `Mouse${e.button}`;
      this.pressed.add(code);
      this.held.add(code);
    });
    target.addEventListener('mouseup', (e) => this.held.delete(`Mouse${e.button}`));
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
