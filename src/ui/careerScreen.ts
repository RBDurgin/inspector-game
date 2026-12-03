// The career desk: who you are (name, rank, reputation, cash), the jobs on offer, and what happened on past jobs.
// Thin: everything shown is computed by `src/career/`.
import { RANK_INFO, REPUTATION, type CareerProfile, type JobRecord } from '../career/profile';
import { AUDIT, GRADE_REP, describeRecord, nextRank } from '../career/progress';
import type { JobOffer } from '../career/jobs';
import { DIFFICULTY_PRESETS } from '../scoring/seed';
import type { Sfx } from '../audio/Sfx';

/** An offer with what the desk shows about its site. */
export interface DeskOffer {
  offer: JobOffer;
  siteName: string;
  contractor: string;
  /** A re-inspection: which visit, and how many items the contractor claims to have fixed. */
  revisit?: { visit: number; recheck: number };
}

export interface CareerRequest {
  profile: CareerProfile;
  offers: readonly DeskOffer[];
  /** The job taken and not yet filed: the desk offers only resuming it or walking away. */
  active: DeskOffer | null;
  /** The re-inspection booked by the last job, shown first among the offers. */
  followUp: DeskOffer | null;
  siteName: (id: string) => string;
  sfx: Sfx;
  /** Called from a click or key press, so it may unlock audio and request pointer lock. */
  onTake: (offer: JobOffer) => void;
  /** Takes the booked re-inspection. */
  onTakeFollowUp: () => void;
  /** Walks off the job in progress (filed as a no-show). */
  onForfeit: () => void;
  onRename: (name: string) => void;
  onRetire: () => void;
  onTitle: () => void;
}

const money = (n: number): string => `$${n.toLocaleString('en-US')}`;
const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

export class CareerScreen {
  private readonly el: HTMLDivElement;
  private done = false;

  constructor(
    parent: HTMLElement,
    private readonly req: CareerRequest,
  ) {
    this.el = el('div', 'title-screen career-screen');
    const p = req.profile;

    const hero = el('header', 'title-hero');
    hero.append(el('p', 'title-kicker', 'County Department of Building Safety'), el('h1', '', 'The office'));

    const card = el('div', 'title-card career-card');

    // Name plate, rank, and the numbers.
    const plate = el('div', 'career-plate');
    const name = document.createElement('input');
    name.className = 'career-name';
    name.value = p.name;
    name.maxLength = 24;
    name.spellcheck = false;
    name.setAttribute('aria-label', 'Your name');
    name.addEventListener('change', () => req.onRename(name.value));
    name.addEventListener('keydown', (e) => {
      if (e.code === 'Enter') name.blur();
    });
    plate.append(el('span', 'career-rank', RANK_INFO[p.rank].title), name);

    const stats = el('div', 'career-stats');
    stats.append(stat('Cash', money(p.cash)), stat('Jobs done', String(p.jobsDone)), stat('Reputation', `${p.reputation} / ${REPUTATION.max}`));

    const bar = el('div', 'career-rep');
    bar.setAttribute('role', 'meter');
    bar.setAttribute('aria-valuemin', String(REPUTATION.min));
    bar.setAttribute('aria-valuemax', String(REPUTATION.max));
    bar.setAttribute('aria-valuenow', String(p.reputation));
    bar.setAttribute('aria-label', 'Reputation');
    const fill = el('div', 'career-rep-fill');
    fill.style.width = `${p.reputation}%`;
    bar.append(fill);
    for (const r of Object.values(RANK_INFO)) {
      if (r.minRep === 0) continue;
      const tick = el('span', 'career-rep-tick');
      tick.style.left = `${r.minRep}%`;
      tick.title = `${r.title} at ${r.minRep}`;
      bar.append(tick);
    }
    const next = nextRank(p.rank);
    const nextLine = el(
      'p',
      'title-hint',
      next ? `${RANK_INFO[next.rank].title} at ${next.minRep} reputation.` : 'Top of the department. Try not to fall.',
    );

    const parts: HTMLElement[] = [plate, stats, bar, nextLine];

    if (p.openBribes.length > 0) {
      const total = p.openBribes.reduce((s, b) => s + b.amount, 0);
      parts.push(
        el(
          'p',
          'career-warning',
          `${p.openBribes.length} envelope${p.openBribes.length === 1 ? '' : 's'} (${money(total)}) still on the books. ` +
            `Each job, an audit has a ${Math.round(AUDIT.chance * 100)}% chance of finding each one.`,
        ),
      );
    }

    const last = p.history.at(-1);
    if (last) {
      parts.push(el('h3', '', `Last job · #${last.no}`), recordBox(last, req.siteName));
    }

    if (req.active) {
      const a = req.active;
      parts.push(el('h3', '', 'Job in progress'));
      const row = el('div', 'career-offers career-active');
      const resume = el('button', 'title-diff career-offer');
      resume.type = 'button';
      const head = el('span', 'title-diff-head');
      head.append(el('kbd', '', '1'), ` Resume: ${a.siteName}`);
      resume.append(
        head,
        ...(a.revisit ? [el('span', 'career-tag', `Re-inspection · visit ${a.revisit.visit}`)] : []),
        el('span', 'title-diff-blurb', `${DIFFICULTY_PRESETS[a.offer.difficulty].label} · ${a.contractor}`),
        el('span', 'career-pay', money(a.offer.pay)),
        el('span', 'title-diff-detail', `Seed ${a.offer.seed} · same house, tags start over`),
      );
      resume.addEventListener('click', () => this.take(a));
      const walk = el('button', 'title-diff career-walk');
      walk.type = 'button';
      walk.append(
        el('span', 'title-diff-head', 'Walk away'),
        el('span', 'title-diff-blurb', `Filed as a no-show F: no fee, ${GRADE_REP.F} reputation.`),
      );
      walk.addEventListener('click', () => {
        if (!window.confirm('Walk off this job? It goes on your record as a no-show F, with no fee.')) return;
        if (this.finish()) req.onForfeit();
      });
      row.append(resume, walk);
      parts.push(
        row,
        el('p', 'title-hint', 'You signed for this job. Finish the inspection or walk away before the desk gives you another.'),
      );
    } else {
      parts.push(el('h3', '', 'Jobs on your desk'));
      const offers = el('div', 'career-offers');
      this.cards().forEach((o, i) => {
        const b = el('button', `title-diff career-offer${o.revisit ? ' career-followup' : ''}`);
        b.type = 'button';
        const head = el('span', 'title-diff-head');
        head.append(el('kbd', '', String(i + 1)), ` ${o.siteName}`);
        b.append(
          head,
          ...(o.revisit
            ? [el('span', 'career-tag', `Re-inspection · visit ${o.revisit.visit} · ${o.revisit.recheck} to re-check`)]
            : []),
          el('span', 'title-diff-blurb', `${DIFFICULTY_PRESETS[o.offer.difficulty].label} · ${o.contractor}`),
          el('span', 'career-pay', money(o.offer.pay)),
          el('span', 'title-diff-detail', o.revisit ? 'The same house, after the fixes' : `Seed ${o.offer.seed}`),
        );
        b.addEventListener('click', () => this.take(o));
        offers.append(b);
      });
      parts.push(offers);
      if (req.followUp) {
        parts.push(el('p', 'title-hint', 'The re-inspection is only on offer now: take another job and someone else gets sent.'));
      }
    }

    if (p.history.length > 1) {
      parts.push(el('h3', '', 'History'));
      const list = el('ol', 'career-history');
      for (const r of [...p.history].reverse().slice(1)) {
        const li = el('li', '');
        li.append(
          el('span', `career-grade grade-${r.grade}`, r.grade),
          el(
            'span',
            '',
            `#${r.no} ${req.siteName(r.site)} · ${r.difficulty}${r.visit > 1 ? ` · re-inspection ${r.visit}` : ''}${r.noShow ? ' · no-show' : ''}`,
          ),
          el('span', 'career-hist-num', `${signed(r.repDelta)} rep · ${signed(r.cashDelta)} $`),
        );
        if (r.audits.length) li.classList.add('audited');
        if (r.rankAfter !== r.rankBefore) li.title = `${RANK_INFO[r.rankBefore].title} → ${RANK_INFO[r.rankAfter].title}`;
        list.append(li);
      }
      parts.push(list);
    }

    const actions = el('div', 'title-actions');
    const title = el('button', 'title-sound', 'Title screen');
    title.type = 'button';
    title.addEventListener('click', () => {
      if (this.finish()) req.onTitle();
    });
    const retire = el('button', 'title-sound career-retire', 'Retire');
    retire.type = 'button';
    retire.title = 'Start a new career (deletes this one)';
    retire.addEventListener('click', () => {
      if (!window.confirm('Retire and start a new career? This one is gone for good.')) return;
      if (this.finish()) req.onRetire();
    });
    actions.append(title, retire);
    parts.push(actions);

    card.append(...parts);
    this.el.append(hero, card);
    parent.appendChild(this.el);
    window.addEventListener('keydown', this.onKey);
  }

  /** The offer cards, the booked re-inspection first. */
  private cards(): DeskOffer[] {
    return this.req.followUp ? [this.req.followUp, ...this.req.offers] : [...this.req.offers];
  }

  private take(o: DeskOffer): void {
    if (!this.finish()) return;
    this.req.sfx.unlock();
    this.req.sfx.play('stamp');
    if (o === this.req.followUp) this.req.onTakeFollowUp();
    else this.req.onTake(o.offer);
  }

  /** Leaves the desk; false if it already left. */
  private finish(): boolean {
    if (this.done) return false;
    this.done = true;
    window.removeEventListener('keydown', this.onKey);
    this.el.remove();
    return true;
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement) return;
    const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
    const o = this.req.active ? (i === 0 ? this.req.active : undefined) : this.cards()[i];
    if (o) this.take(o);
  };
}

function recordBox(r: JobRecord, siteName: (id: string) => string): HTMLElement {
  const box = el('div', `career-last${r.audits.length ? ' audited' : ''}`);
  const top = el('div', 'career-last-top');
  top.append(
    el('span', `career-grade grade-${r.grade}`, r.grade),
    el('span', '', `${siteName(r.site)} · ${r.difficulty} · ${r.noShow ? 'no-show' : `${r.total} / ${r.max} points`}`),
  );
  box.append(top, ...describeRecord(r).map((l) => el('p', '', l)));
  return box;
}

function stat(label: string, value: string): HTMLElement {
  const s = el('div', 'career-stat');
  s.append(el('span', 'career-stat-label', label), el('span', 'career-stat-value', value));
  return s;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}
