// The report screen after submitting: grade, verdict, and every item with the player's tag, the truth, and the quip.
import { getViolation, type Trade } from '../data/codebook';
import { tradeChip } from './tradeChip';
import { tagLabel } from '../inspection/clipboardView';
import type { Difficulty } from '../scoring/seed';
import type { ItemResult, Outcome, ReportScore } from '../scoring/scoring';
import type { ClaimResult } from '../career/reinspect';

export interface ReportRequest {
  score: ReportScore;
  names: ReadonlyMap<string, string>;
  /** Each item's trade, for its chip. */
  trades: ReadonlyMap<string, Trade>;
  seed: number;
  difficulty: Difficulty;
  /** The site's contractor: their name, and their excuse for a violation. */
  contractor: { name: string; excuse: (violationId: string) => string };
  /** On a re-inspection: what really happened to each fix the contractor claimed, by item id. */
  claims?: ReadonlyMap<string, ClaimResult>;
  onReplay: () => void;
  onNew: () => void;
  onTitle: () => void;
  /**
   * A career job: what filing it did (null if it couldn't be filed) and the way back to the desk, which replaces
   * the replay / next buttons.
   */
  career?: { lines: readonly string[] | null; onOffice: () => void };
}

const OUTCOME_LABELS: Record<Outcome, string> = {
  correct: 'Correct citation',
  'wrong-cite': 'Right item, wrong code',
  missed: 'Missed defect',
  'false-flag': 'False flag',
  cleared: 'Correctly cleared',
  unchecked: 'Not inspected',
};

const FALSE_FLAG_QUIP = 'The contractor is framing this one. Literally.';

function quipFor(r: ItemResult): string | null {
  if (r.outcome === 'false-flag') return FALSE_FLAG_QUIP;
  if (r.violations.length === 0) return null;
  const cited = r.tag?.kind === 'violation' ? r.tag.violationId : undefined;
  const id = cited && r.violations.includes(cited) ? cited : r.violations[0]!;
  return getViolation(id)?.quip ?? null;
}

function verdictLine(s: ReportScore): string {
  const defects = s.items.filter((i) => i.violations.length > 0).length;
  if (s.verdict === s.correctVerdict) {
    return s.verdict === 'fail'
      ? `You failed the house. Correct: it had ${defects} defect${defects === 1 ? '' : 's'}.`
      : 'You passed the house. Correct: it was clean. Rare, but it happens.';
  }
  return s.verdict === 'pass'
    ? `You passed a house with ${defects} defect${defects === 1 ? '' : 's'}. The homeowner will remember your name.`
    : 'You failed a code-compliant house. The contractor is calling their lawyer.';
}

/** The violation to make the contractor answer for: the one you cited if it was real, else the first. */
function caughtViolation(r: ItemResult): string | null {
  if (r.outcome !== 'correct' && r.outcome !== 'wrong-cite') return null;
  const cited = r.tag?.kind === 'violation' ? r.tag.violationId : undefined;
  return cited && r.violations.includes(cited) ? cited : (r.violations[0] ?? null);
}

function bribeLine(s: ReportScore, from: string): HTMLElement | null {
  if (!s.bribe) return null;
  return s.bribe.accepted
    ? el('p', 'report-bribe taken', `You kept a $${s.bribe.amount} envelope from ${from}. (${signed(s.bribePoints)})`)
    : el('p', 'report-bribe declined', `You turned down a $${s.bribe.amount} envelope from ${from}. Clean hands.`);
}

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

const violationName = (id: string | null): string => {
  if (!id) return '';
  const v = getViolation(id);
  return v ? `${v.section} ${v.title}` : id;
};

/** One line on what happened to a claimed fix. */
export function claimLine(c: ClaimResult): string {
  switch (c.outcome) {
    case 'fixed':
      return 'Claimed fixed: really fixed. ✔';
    case 'untouched':
      return 'Claimed fixed: never touched.';
    case 'botched':
      return `Claimed fixed: botched. Now ${violationName(c.after)}.`;
  }
}

export class ReportScreen {
  private readonly el: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'report-backdrop';
    this.el.hidden = true;
    parent.appendChild(this.el);
  }

  show(req: ReportRequest): void {
    const { score: s } = req;
    const sheet = el('div', 'clipboard report');
    const head = el('header', 'report-head');
    const heading = el('div', '');
    heading.append(
      el('h2', '', 'Inspection report'),
      el('p', 'clipboard-status', `Seed ${req.seed} · ${req.difficulty}`),
    );
    head.append(heading, el('div', `report-grade grade-${s.grade}`, s.grade));

    const summary = el('p', 'report-summary');
    summary.append(
      el('strong', '', `${s.total} / ${s.max} points`),
      el('span', `report-verdict ${s.verdict === s.correctVerdict ? 'good' : 'bad'}`, ` ${verdictLine(s)} (${signed(s.verdictPoints)})`),
    );

    const bribe = bribeLine(s, req.contractor.name);

    const list = el('ol', 'report-items');
    for (const r of s.items) {
      const li = el('li', `report-item outcome-${r.outcome}`);
      const top = el('div', 'report-item-top');
      const name = el('span', 'option-title');
      const trade = req.trades.get(r.id);
      if (trade) name.append(tradeChip(trade));
      name.append(req.names.get(r.id) ?? r.id);
      top.append(
        name,
        el('span', 'report-points', r.points === 0 ? '0' : signed(r.points)),
      );
      li.append(top, el('div', 'report-outcome', OUTCOME_LABELS[r.outcome]));
      const truth = r.violations.length
        ? r.violations.map((v) => {
            const viol = getViolation(v);
            return viol ? `${viol.section} ${viol.title}` : v;
          }).join('; ')
        : 'Compliant';
      li.append(el('div', 'option-desc', `You: ${tagLabel(r.tag)} · Truth: ${truth}`));
      const claim = req.claims?.get(r.id);
      if (claim) li.append(el('div', `report-claim claim-${claim.outcome}`, claimLine(claim)));
      const quip = quipFor(r);
      if (quip) li.append(el('div', 'report-quip', `“${quip}”`));
      const caught = caughtViolation(r);
      if (caught) li.append(el('div', 'report-excuse', `${req.contractor.name}: “${req.contractor.excuse(caught)}”`));
      list.append(li);
    }

    const buttons = el('div', 'submit-buttons');
    const title = el('button', 'verdict', 'Title screen');
    title.addEventListener('click', req.onTitle);
    let career: HTMLElement | null = null;
    if (req.career) {
      const office = el('button', 'verdict verdict-pass', 'Back to the office');
      office.addEventListener('click', req.career.onOffice);
      buttons.append(title, office);
      career = el('div', 'report-career');
      const lines = req.career.lines ?? ['This job was no longer on your desk, so it was not filed.'];
      career.append(...lines.map((l) => el('p', '', l)));
    } else {
      const replay = el('button', 'verdict', 'Same house again');
      replay.addEventListener('click', req.onReplay);
      const next = el('button', 'verdict verdict-pass', 'Next inspection');
      next.addEventListener('click', req.onNew);
      buttons.append(title, replay, next);
    }

    sheet.append(head, summary, ...(bribe ? [bribe] : []), ...(career ? [career] : []), list, buttons);
    this.el.replaceChildren(sheet);
    this.el.hidden = false;
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}
