// The title screen: pick a job site and a difficulty, see or enter the seed, toggle sound, and start. Shown before the game
// (and its seeded house) is built.
import { GAME_TITLE } from '../core/meta';
import { difficultyDetail, readSeedInput, type Run } from '../core/runSetup';
import { DIFFICULTIES, DIFFICULTY_PRESETS, randomSeed, type Difficulty } from '../scoring/seed';
import type { Sfx } from '../audio/Sfx';
import { CONTROLS_HTML } from './screens';

/** A site card: a playable site, or a locked teaser. */
export interface SiteCard {
  id: string;
  name: string;
  blurb: string;
  /** e.g. "Permit … · contractor". */
  detail: string;
  locked: boolean;
}

export interface TitleRequest {
  sites: readonly SiteCard[];
  /** The initially selected site id (falls back to the first unlocked card). */
  site: string;
  seed: number;
  difficulty: Difficulty;
  sfx: Sfx;
  /** Called from a click or key press, so it may unlock audio and request pointer lock. */
  onStart: (run: Run) => void;
  /** Career mode: one line about the saved career, and opening the desk. */
  career: { summary: string; onOpen: () => void };
}

export class TitleScreen {
  private readonly el: HTMLDivElement;
  private difficulty: Difficulty;
  private site: string;
  private readonly siteCards = new Map<string, HTMLButtonElement>();
  private readonly cards = new Map<Difficulty, HTMLButtonElement>();
  /** Each difficulty card's defect-count line, which depends on the site. */
  private readonly details = new Map<Difficulty, HTMLSpanElement>();
  private readonly seedInput: HTMLInputElement;
  private readonly seedError: HTMLParagraphElement;
  private readonly soundBtn: HTMLButtonElement;
  private done = false;

  constructor(
    parent: HTMLElement,
    private readonly req: TitleRequest,
  ) {
    this.difficulty = req.difficulty;
    const open = req.sites.filter((s) => !s.locked);
    if (open.length === 0) throw new Error('no playable sites');
    this.site = open.some((s) => s.id === req.site) ? req.site : open[0]!.id;
    this.el = el('div', 'title-screen');

    const hero = el('header', 'title-hero');
    hero.append(
      el('p', 'title-kicker', 'County Department of Building Safety'),
      el('h1', '', GAME_TITLE),
      el('p', 'title-tagline', 'Walk the jobsite. Find the defects. Ruin a contractor’s day.'),
    );

    const card = el('div', 'title-card');
    const modeRow = el('div', 'title-modes');
    const quick = el('button', 'title-diff selected');
    quick.type = 'button';
    quick.setAttribute('aria-pressed', 'true');
    quick.append(
      el('span', 'title-diff-head', 'Quick play'),
      el('span', 'title-diff-blurb', 'Any site, any seed. Nothing is kept.'),
    );
    const career = el('button', 'title-diff');
    career.type = 'button';
    career.setAttribute('aria-pressed', 'false');
    const careerHead = el('span', 'title-diff-head');
    careerHead.append(el('kbd', '', 'K'), ' Career');
    career.append(
      careerHead,
      el('span', 'title-diff-blurb', 'Take jobs, build a reputation, get promoted. Saved in this browser.'),
      el('span', 'title-diff-detail', req.career.summary),
    );
    career.addEventListener('click', () => this.openCareer());
    modeRow.append(quick, career);

    const siteRow = el('div', 'title-sites');
    siteRow.setAttribute('role', 'radiogroup');
    siteRow.setAttribute('aria-label', 'Job site');
    for (const s of req.sites) {
      const b = el('button', 'title-diff title-site');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.append(el('span', 'title-diff-head', s.name), el('span', 'title-diff-blurb', s.blurb), el('span', 'title-diff-detail', s.detail));
      if (s.locked) {
        b.disabled = true;
        b.classList.add('locked');
        b.setAttribute('aria-disabled', 'true');
      } else {
        b.addEventListener('click', () => this.setSite(s.id, true));
        this.siteCards.set(s.id, b);
      }
      siteRow.append(b);
    }

    const diffRow = el('div', 'title-difficulties');
    diffRow.setAttribute('role', 'radiogroup');
    diffRow.setAttribute('aria-label', 'Difficulty');
    DIFFICULTIES.forEach((d, i) => {
      const p = DIFFICULTY_PRESETS[d];
      const b = el('button', 'title-diff');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      const head = el('span', 'title-diff-head');
      head.append(el('kbd', '', String(i + 1)), ` ${p.label}`);
      const detail = el('span', 'title-diff-detail', difficultyDetail(d, this.site));
      this.details.set(d, detail);
      b.append(head, el('span', 'title-diff-blurb', p.blurb), detail);
      b.addEventListener('click', () => this.setDifficulty(d, true));
      this.cards.set(d, b);
      diffRow.append(b);
    });

    const seedRow = el('div', 'title-seed');
    const label = el('label', '', 'Seed');
    this.seedInput = document.createElement('input');
    this.seedInput.id = 'title-seed-input';
    label.htmlFor = this.seedInput.id;
    this.seedInput.inputMode = 'numeric';
    this.seedInput.autocomplete = 'off';
    this.seedInput.spellcheck = false;
    this.seedInput.value = String(req.seed);
    this.seedInput.addEventListener('input', () => this.validate());
    const roll = el('button', 'title-roll', 'Random');
    roll.type = 'button';
    roll.title = 'Roll a random seed';
    roll.addEventListener('click', () => {
      this.seedInput.value = String(randomSeed());
      this.validate();
      req.sfx.play('click');
    });
    seedRow.append(label, this.seedInput, roll);
    this.seedError = el('p', 'title-seed-error');
    const seedHint = el('p', 'title-hint', 'Same site, seed, and difficulty, same house. Share it to compare reports.');

    const actions = el('div', 'title-actions');
    this.soundBtn = el('button', 'title-sound');
    this.soundBtn.type = 'button';
    this.soundBtn.addEventListener('click', () => this.toggleSound());
    const start = el('button', 'title-start');
    start.type = 'button';
    start.append(el('kbd', '', 'Enter'), ' Start inspection');
    start.addEventListener('click', () => this.start());
    actions.append(this.soundBtn, start);

    card.append(el('h3', '', 'Mode'), modeRow, el('h3', '', 'Job site'), siteRow, el('h3', '', 'Difficulty'), diffRow, el('h3', '', 'House'), seedRow, this.seedError, seedHint, actions);

    const controls = el('p', 'title-controls');
    controls.innerHTML = CONTROLS_HTML;

    this.el.append(hero, card, controls);
    parent.appendChild(this.el);
    this.setSite(this.site, false);
    this.setDifficulty(this.difficulty, false);
    this.renderSound();
    window.addEventListener('keydown', this.onKey);
  }

  private setSite(id: string, audible: boolean): void {
    this.site = id;
    for (const [k, b] of this.siteCards) {
      b.classList.toggle('selected', k === id);
      b.setAttribute('aria-checked', String(k === id));
    }
    for (const [d, span] of this.details) span.textContent = difficultyDetail(d, id);
    if (audible) this.req.sfx.play('click');
  }

  private setDifficulty(d: Difficulty, audible: boolean): void {
    this.difficulty = d;
    for (const [k, b] of this.cards) {
      b.classList.toggle('selected', k === d);
      b.setAttribute('aria-checked', String(k === d));
    }
    if (audible) this.req.sfx.play('click');
  }

  private toggleSound(): void {
    this.req.sfx.unlock();
    this.req.sfx.toggleMuted();
    this.renderSound();
    this.req.sfx.play('click');
  }

  private renderSound(): void {
    this.soundBtn.replaceChildren(el('kbd', '', 'M'), ` Sound: ${this.req.sfx.isMuted ? 'off' : 'on'}`);
    this.soundBtn.setAttribute('aria-pressed', String(!this.req.sfx.isMuted));
  }

  private validate(): number | null {
    const r = readSeedInput(this.seedInput.value);
    this.seedError.textContent = r.ok ? '' : r.message;
    this.seedInput.classList.toggle('invalid', !r.ok);
    return r.ok ? r.seed : null;
  }

  private start(): void {
    if (this.done) return;
    const seed = this.validate();
    if (seed === null) {
      this.req.sfx.play('nope');
      this.seedInput.focus();
      return;
    }
    this.done = true;
    window.removeEventListener('keydown', this.onKey);
    this.req.sfx.unlock();
    this.req.sfx.play('stamp');
    this.el.remove();
    this.req.onStart({ site: this.site, seed, difficulty: this.difficulty });
  }

  private openCareer(): void {
    if (this.done) return;
    this.done = true;
    window.removeEventListener('keydown', this.onKey);
    this.req.sfx.unlock();
    this.req.sfx.play('paper');
    this.el.remove();
    this.req.career.onOpen();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      this.start();
      return;
    }
    // Typing in the seed field shouldn't change difficulty or sound.
    if (e.target === this.seedInput) return;
    const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    const d = DIFFICULTIES[i];
    if (d) this.setDifficulty(d, true);
    else if (e.code === 'KeyM') this.toggleSound();
    else if (e.code === 'KeyK') this.openCareer();
  };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}
