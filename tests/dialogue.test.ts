import { describe, expect, it } from 'vitest';
import { applyEffects, bribeReady, choose, fillText, holds, start, validateTree, view } from '../src/dialogue/engine';
import { FLAGS, type DialogueContext, type DialogueTree } from '../src/dialogue/types';

const ctx = (over: Partial<DialogueContext> = {}): DialogueContext => ({
  defectCount: 2,
  tagged: 0,
  total: 10,
  bribe: null,
  reinspection: false,
  vars: { name: 'Gary', company: 'G Co.', deflect: 'panel', amount: '$500', claims: '3' },
  ...over,
});

const tree: DialogueTree = {
  entry: [{ when: [{ kind: 'flag', flag: 'met' }], to: 'again' }, { to: 'hello' }],
  nodes: {
    hello: {
      text: "I'm {name}. Skip the {deflect}.",
      effects: [{ kind: 'set', flag: 'met' }],
      choices: [
        { text: 'Secret', next: 'secret', when: [{ kind: 'house-defective' }] },
        { text: 'Bye', next: null, effects: [{ kind: 'set', flag: 'bye' }] },
      ],
    },
    again: { text: 'Back again.', choices: [{ text: 'Bye', next: null }] },
    secret: { text: 'Shh.', choices: [{ text: 'Bye', next: null }] },
  },
};

describe('conditions and effects', () => {
  const none = new Set<string>();
  it('reads flags, defects, progress, and negation', () => {
    expect(holds({ kind: 'flag', flag: 'x' }, ctx(), new Set(['x']))).toBe(true);
    expect(holds({ kind: 'flag', flag: 'x', is: false }, ctx(), new Set(['x']))).toBe(false);
    expect(holds({ kind: 'house-defective' }, ctx({ defectCount: 0 }), none)).toBe(false);
    expect(holds({ kind: 'house-defective', is: false }, ctx({ defectCount: 0 }), none)).toBe(true);
    expect(holds({ kind: 'reinspection' }, ctx(), none)).toBe(false);
    expect(holds({ kind: 'reinspection' }, ctx({ reinspection: true }), none)).toBe(true);
    expect(holds({ kind: 'progress', atLeast: 0.5 }, ctx({ tagged: 4 }), none)).toBe(false);
    expect(holds({ kind: 'progress', atLeast: 0.5 }, ctx({ tagged: 5 }), none)).toBe(true);
    expect(holds({ kind: 'not', cond: { kind: 'progress', atLeast: 0.5 } }, ctx({ tagged: 5 }), none)).toBe(false);
  });

  it('a bribe is ready once, after enough is tagged', () => {
    const bribe = { amount: 500, atProgress: 0.5 };
    expect(bribeReady(null, none, 10, 10)).toBe(false);
    expect(bribeReady(bribe, none, 4, 10)).toBe(false);
    expect(bribeReady(bribe, none, 5, 10)).toBe(true);
    expect(bribeReady(bribe, new Set([FLAGS.bribeOffered]), 9, 10)).toBe(false);
    expect(holds({ kind: 'bribe-ready' }, ctx({ bribe, tagged: 6 }), none)).toBe(true);
  });

  it('sets and clears flags without mutating the input', () => {
    const before = new Set(['a']);
    const after = applyEffects(before, [{ kind: 'set', flag: 'b' }, { kind: 'clear', flag: 'a' }]);
    expect([...after]).toEqual(['b']);
    expect([...before]).toEqual(['a']);
  });

  it('fills known placeholders and leaves unknown ones', () => {
    expect(fillText('{name} has {amount} and {nope}', ctx().vars)).toBe('Gary has $500 and {nope}');
  });
});

describe('engine', () => {
  it('opens at the first entry that applies and runs its effects', () => {
    const s = start(tree, ctx(), new Set());
    expect(s.nodeId).toBe('hello');
    expect(s.flags.has('met')).toBe(true);
    expect(start(tree, ctx(), s.flags).nodeId).toBe('again');
  });

  it('shows filled text and only the choices whose conditions hold', () => {
    const s = start(tree, ctx(), new Set());
    expect(view(tree, s, ctx())).toEqual({ text: "I'm Gary. Skip the panel.", choices: ['Secret', 'Bye'] });
    expect(view(tree, s, ctx({ defectCount: 0 }))!.choices).toEqual(['Bye']);
  });

  it('chooses by offered index, applies effects, and ends on a null link', () => {
    const clean = ctx({ defectCount: 0 });
    const s = start(tree, clean, new Set());
    const end = choose(tree, s, clean, 0); // "Bye" is the only offered choice
    expect(end.nodeId).toBeNull();
    expect(end.flags.has('bye')).toBe(true);
    expect(view(tree, end, clean)).toBeNull();
    expect(choose(tree, s, ctx(), 0).nodeId).toBe('secret');
    expect(choose(tree, s, ctx(), 7)).toBe(s);
  });
});

describe('validateTree', () => {
  it('accepts a sound tree', () => {
    expect(validateTree(tree)).toEqual([]);
  });

  it('reports dead ends, dangling links, orphans, and bad placeholders', () => {
    const bad: DialogueTree = {
      entry: [{ to: 'a' }, { when: [{ kind: 'house-defective' }], to: 'a' }],
      nodes: {
        a: { text: 'Hi {who}', choices: [{ text: 'Loop', next: 'b' }, { text: 'Gone', next: 'zzz' }] },
        b: { text: 'Loop', choices: [{ text: 'Back', next: 'a' }] },
        c: { text: 'Orphan', choices: [{ text: 'Only if', next: null, when: [{ kind: 'house-defective' }] }] },
        d: { text: 'Empty', choices: [] },
      },
    };
    const errors = validateTree(bad).join('\n');
    expect(errors).toMatch(/last entry must be unconditional/);
    expect(errors).toMatch(/unknown placeholder \{who\}/);
    expect(errors).toMatch(/missing node "zzz"/);
    expect(errors).toMatch(/c: unreachable/);
    expect(errors).toMatch(/c: every choice is conditional/);
    expect(errors).toMatch(/d: no choices/);
    expect(errors).toMatch(/a: cannot reach an ending/);
    expect(errors).toMatch(/b: cannot reach an ending/);
  });
});
