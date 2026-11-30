/** The controls cheat sheet, shared by the title and pause screens. */
export const CONTROLS_HTML =
  '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move · <kbd>Shift</kbd> sprint · ' +
  '<kbd>C</kbd> crouch · mouse to look<br>' +
  '<kbd>1</kbd>–<kbd>5</kbd> tools · click to use · <kbd>E</kbd> inspect · <kbd>T</kbd> talk · <kbd>B</kbd> work order<br>' +
  '<kbd>R</kbd> submit report · <kbd>M</kbd> sound on/off · <kbd>Esc</kbd> pause';

/** Full-screen HTML overlay for the paused screen. */
export class Overlay {
  readonly el: HTMLDivElement;
  private readonly heading: HTMLHeadingElement;
  private readonly sub: HTMLParagraphElement;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'overlay';
    this.heading = document.createElement('h1');
    this.sub = document.createElement('p');
    this.sub.className = 'overlay-sub';
    const controls = document.createElement('p');
    controls.className = 'overlay-controls';
    controls.innerHTML = CONTROLS_HTML;
    this.el.append(this.heading, this.sub, controls);
    parent.appendChild(this.el);
  }

  show(heading: string, sub: string): void {
    this.heading.textContent = heading;
    this.sub.textContent = sub;
    this.el.hidden = false;
  }

  hide(): void {
    this.el.hidden = true;
  }
}
