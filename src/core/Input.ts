/** Tracks which keys are held, by `KeyboardEvent.code` (layout-independent: 'KeyW', 'ShiftLeft', ...). */
export class Input {
  private readonly held = new Set<string>();

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => this.held.add(e.code));
    target.addEventListener('keyup', (e) => this.held.delete(e.code));
    target.addEventListener('blur', () => this.held.clear());
  }

  isDown(...codes: string[]): boolean {
    return codes.some((c) => this.held.has(c));
  }

  clear(): void {
    this.held.clear();
  }
}
