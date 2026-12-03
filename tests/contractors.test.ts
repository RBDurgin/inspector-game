import { describe, expect, it } from 'vitest';
import { CONTRACTORS, contractorFor, excuseFor } from '../src/data/contractors';
import { SITES } from '../src/data/levels';
import { CODEBOOK } from '../src/data/codebook';
import { choose, start, validateTree, view } from '../src/dialogue/engine';
import { FLAGS, type DialogueContext } from '../src/dialogue/types';
import { BRIBE, bribeChance, rollBribe, rollDeflection, streamSeed } from '../src/dialogue/rolls';

describe('contractors', () => {
  it('one per site, and every site has one', () => {
    expect(CONTRACTORS.map((c) => c.siteId).sort()).toEqual(SITES.map((s) => s.id).sort());
  });

  for (const c of CONTRACTORS) {
    describe(c.name, () => {
      const site = SITES.find((s) => s.id === c.siteId)!;

      it('has a sound dialogue tree (no dead ends)', () => {
        expect(validateTree(c.tree)).toEqual([]);
      });

      it("has an excuse for every violation of the site's trades, and none for other ids", () => {
        const ids = CODEBOOK.filter((v) => site.trades.includes(v.trade)).map((v) => v.id);
        expect(Object.keys(c.excuses).sort()).toEqual([...ids].sort());
        for (const id of ids) expect(excuseFor(c, id)).toBe(c.excuses[id]);
        expect(excuseFor(c, 'X-UNKNOWN')).toMatch(/never seen/i);
      });

      it('signs the work order', () => {
        expect(site.briefing.contractorNote).toMatch(new RegExp(`${c.name}$`));
      });
    });
  }
});

describe('the shared conversation', () => {
  const gary = contractorFor('elm-street')!;
  const ctx = (over: Partial<DialogueContext> = {}): DialogueContext => ({
    defectCount: 3,
    tagged: 0,
    total: 10,
    bribe: { amount: 450, atProgress: 0.5 },
    reinspection: false,
    vars: { name: 'Gary', company: gary.company, deflect: 'electrical panel', amount: '$450', claims: '3' },
    ...over,
  });
  const pick = (c: DialogueContext, s: ReturnType<typeof start>, label: RegExp) => {
    const i = view(gary.tree, s, c)!.choices.findIndex((t) => label.test(t));
    expect(i, `no choice matching ${label}`).toBeGreaterThanOrEqual(0);
    return choose(gary.tree, s, c, i);
  };

  it('greets, then deflects with the seeded item', () => {
    const c = ctx();
    const s = start(gary.tree, c, new Set());
    expect(view(gary.tree, s, c)!.text).toMatch(/I'm Gary/);
    const d = pick(c, s, /know about/);
    expect(view(gary.tree, d, c)!.text).toMatch(/electrical panel/);
    expect(start(gary.tree, c, d.flags).nodeId).toBe('again');
  });

  it('opens a re-inspection on the claimed fixes, once', () => {
    for (const c of CONTRACTORS) {
      const cx = ctx({ reinspection: true, vars: { ...ctx().vars, name: c.name, claims: '4' } });
      const s = start(c.tree, cx, new Set());
      expect(s.nodeId).toBe('claim');
      expect(view(c.tree, s, cx)!.text).toMatch(/4/);
      expect(s.flags.has(FLAGS.met)).toBe(true);
      const pushed = choose(c.tree, s, cx, 0);
      expect(pushed.nodeId).toBe('claimPush');
      expect(start(c.tree, cx, pushed.flags).nodeId).toBe('again');
    }
    // Not on a first visit, and the bribe still comes first.
    expect(start(gary.tree, ctx(), new Set()).nodeId).toBe('greet');
    expect(start(gary.tree, ctx({ reinspection: true, tagged: 5 }), new Set()).nodeId).toBe('bribe');
  });

  it('offers the bribe late, once; taking it then handing it back', () => {
    const early = start(gary.tree, ctx({ tagged: 4 }), new Set([FLAGS.met]));
    expect(early.nodeId).toBe('again');
    const c = ctx({ tagged: 5 });
    const offer = start(gary.tree, c, new Set([FLAGS.met]));
    expect(view(gary.tree, offer, c)!.text).toMatch(/\$450/);
    expect(offer.flags.has(FLAGS.bribeOffered)).toBe(true);
    const took = pick(c, offer, /Take the envelope/);
    expect(took.flags.has(FLAGS.bribeAccepted)).toBe(true);
    const done = choose(gary.tree, took, c, 0);
    expect(done.nodeId).toBeNull();
    // Holding the envelope, the next talk is about it.
    const holding = start(gary.tree, c, done.flags);
    expect(holding.nodeId).toBe('holding');
    const back = pick(c, holding, /envelope back/);
    expect(back.flags.has(FLAGS.bribeAccepted)).toBe(false);
    expect(back.flags.has(FLAGS.bribeReturned)).toBe(true);
    // Never offered twice.
    expect(start(gary.tree, ctx({ tagged: 9 }), back.flags).nodeId).toBe('late');
  });

  it('declining sets its flag and never accepts', () => {
    const c = ctx({ tagged: 8 });
    const s = pick(c, start(gary.tree, c, new Set()), /Put that away/);
    expect(s.flags.has(FLAGS.bribeDeclined)).toBe(true);
    expect(s.flags.has(FLAGS.bribeAccepted)).toBe(false);
  });
});

describe('bribe roll', () => {
  it('is deterministic per seed and defect count', () => {
    for (let seed = 1; seed <= 50; seed++) expect(rollBribe(seed, 4, 1)).toEqual(rollBribe(seed, 4, 1));
  });

  it('gets likelier with more defects, and is rare on a clean house', () => {
    expect(bribeChance(0)).toBe(BRIBE.cleanChance);
    expect(bribeChance(2)).toBeLessThan(bribeChance(5));
    expect(bribeChance(50, 3)).toBe(BRIBE.maxChance);
    const rate = (defects: number) => {
      let n = 0;
      for (let seed = 1; seed <= 2000; seed++) if (rollBribe(seed, defects)) n++;
      return n / 2000;
    };
    const [clean, few, many] = [rate(0), rate(2), rate(6)];
    expect(clean).toBeLessThan(0.08);
    expect(few).toBeGreaterThan(clean);
    expect(many).toBeGreaterThan(few);
    expect(many).toBeCloseTo(bribeChance(6), 1);
  });

  it('offers a sane amount late in the run', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const b = rollBribe(seed, 5, 2);
      if (!b) continue;
      expect(b.amount % 50).toBe(0);
      expect(b.amount).toBeGreaterThanOrEqual(50);
      expect(b.atProgress).toBeGreaterThanOrEqual(BRIBE.minProgress);
      expect(b.atProgress).toBeLessThanOrEqual(BRIBE.maxProgress);
    }
  });

  it('uses a stream independent of the run seed', () => {
    expect(streamSeed(1, 0xb1be)).not.toBe(streamSeed(2, 0xb1be));
    expect(streamSeed(1, 0xb1be)).not.toBe(streamSeed(1, 0xdef1));
  });
});

describe('deflection roll', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const bad = new Set(['c']);

  it('is deterministic, honest (a real defect) or proud (a compliant item) by chance', () => {
    expect(rollDeflection(7, ids, bad, 0.5)).toBe(rollDeflection(7, ids, bad, 0.5));
    for (let seed = 1; seed <= 50; seed++) {
      expect(rollDeflection(seed, ids, bad, 1)).toBe('c');
      expect(rollDeflection(seed, ids, bad, 0)).not.toBe('c');
    }
  });

  it('falls back to whatever kind exists', () => {
    expect(rollDeflection(3, ids, new Set(), 1)).not.toBeNull();
    expect(rollDeflection(3, ['c'], bad, 0)).toBe('c');
    expect(rollDeflection(3, [], bad, 0.5)).toBeNull();
  });
});
