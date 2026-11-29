/** Full-screen HTML overlay for the title / paused screens. */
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
    controls.innerHTML =
      '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move · <kbd>Shift</kbd> sprint · ' +
      '<kbd>C</kbd> crouch · mouse to look<br>' +
      '<kbd>1</kbd>–<kbd>4</kbd> tools · click to use · <kbd>E</kbd> inspect · <kbd>B</kbd> work order · <kbd>R</kbd> submit report · <kbd>Esc</kbd> pause';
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
