import { describe, expect, it } from 'vitest';
import { Clipboard, sameTag } from '../src/inspection/Clipboard';
import {
  clipboardOptions,
  initialSelection,
  moveSelection,
  optionForKey,
  tagLabel,
} from '../src/inspection/clipboardView';
import { violationsForTrade } from '../src/data/codebook';

const make = () =>
  new Clipboard([
    { id: 'outlet', trade: 'electrical' },
    { id: 'sink', trade: 'plumbing' },
    { id: 'panel', trade: 'electrical' },
  ]);

describe('Clipboard', () => {
  it('starts empty', () => {
    const c = make();
    expect(c.get('outlet')).toBeUndefined();
    expect(c.summary()).toEqual({ total: 3, tagged: 0, ok: 0, cited: 0 });
  });

  it('tags, retags, and clears', () => {
    const c = make();
    c.set('outlet', { kind: 'violation', violationId: 'E-GFCI' });
    expect(c.get('outlet')).toEqual({ kind: 'violation', violationId: 'E-GFCI' });
    c.set('outlet', { kind: 'ok' });
    expect(c.get('outlet')).toEqual({ kind: 'ok' });
    c.clear('outlet');
    expect(c.get('outlet')).toBeUndefined();
  });

  it('summarizes and lists entries in item order', () => {
    const c = make();
    c.set('panel', { kind: 'violation', violationId: 'E-DOUBLE-TAP' });
    c.set('outlet', { kind: 'ok' });
    expect(c.summary()).toEqual({ total: 3, tagged: 2, ok: 1, cited: 1 });
    expect(c.entries().map(([id]) => id)).toEqual(['outlet', 'panel']);
  });

  it('rejects unknown items, unknown violations, and the wrong trade', () => {
    const c = make();
    expect(() => c.set('ghost', { kind: 'ok' })).toThrow(/unknown inspectable/);
    expect(() => c.clear('ghost')).toThrow(/unknown inspectable/);
    expect(() => c.set('sink', { kind: 'violation', violationId: 'P-NOPE' })).toThrow(/unknown violation/);
    expect(() => c.set('sink', { kind: 'violation', violationId: 'E-GFCI' })).toThrow(/electrical/);
    expect(c.get('sink')).toBeUndefined();
  });

  it('rejects duplicate item ids', () => {
    expect(() => new Clipboard([{ id: 'a', trade: 'plumbing' }, { id: 'a', trade: 'plumbing' }])).toThrow();
  });

  it('freezes tags once locked', () => {
    const c = make();
    c.set('outlet', { kind: 'ok' });
    c.lock();
    expect(c.isLocked).toBe(true);
    expect(() => c.set('outlet', { kind: 'violation', violationId: 'E-GFCI' })).toThrow(/submitted/);
    expect(() => c.clear('outlet')).toThrow(/submitted/);
    expect(c.get('outlet')).toEqual({ kind: 'ok' });
  });

  it('stores a copy of the tag', () => {
    const c = make();
    const tag = { kind: 'violation' as const, violationId: 'E-GFCI' };
    c.set('outlet', tag);
    tag.violationId = 'E-POLARITY';
    expect(c.get('outlet')).toEqual({ kind: 'violation', violationId: 'E-GFCI' });
  });
});

describe('sameTag', () => {
  it('compares tags by value', () => {
    expect(sameTag(undefined, undefined)).toBe(true);
    expect(sameTag({ kind: 'ok' }, undefined)).toBe(false);
    expect(sameTag({ kind: 'ok' }, { kind: 'ok' })).toBe(true);
    expect(sameTag({ kind: 'ok' }, { kind: 'violation', violationId: 'E-GFCI' })).toBe(false);
    expect(sameTag({ kind: 'violation', violationId: 'E-GFCI' }, { kind: 'violation', violationId: 'E-GFCI' })).toBe(true);
    expect(sameTag({ kind: 'violation', violationId: 'E-GFCI' }, { kind: 'violation', violationId: 'E-POLARITY' })).toBe(false);
  });
});

describe('clipboard view', () => {
  it('lists Looks OK first, then the trade\'s violations with number keys', () => {
    const opts = clipboardOptions('plumbing');
    expect(opts[0]?.tag).toEqual({ kind: 'ok' });
    expect(opts[0]?.key).toBe('0');
    expect(opts.slice(1).map((o) => o.violation?.id)).toEqual(violationsForTrade('plumbing').map((v) => v.id));
    expect(opts.slice(1, 10).map((o) => o.key)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9'].slice(0, opts.length - 1));
  });

  it('selects the current tag, or Looks OK when untagged', () => {
    const opts = clipboardOptions('electrical');
    expect(initialSelection(opts, undefined)).toBe(0);
    const i = initialSelection(opts, { kind: 'violation', violationId: 'E-OPEN-GROUND' });
    expect(opts[i]?.violation?.id).toBe('E-OPEN-GROUND');
  });

  it('wraps selection movement', () => {
    expect(moveSelection(0, -1, 5)).toBe(4);
    expect(moveSelection(4, 1, 5)).toBe(0);
    expect(moveSelection(2, 1, 5)).toBe(3);
    expect(moveSelection(0, 1, 0)).toBe(0);
  });

  it('maps shortcut keys to options', () => {
    const opts = clipboardOptions('electrical');
    expect(optionForKey(opts, '0')).toBe(0);
    expect(optionForKey(opts, '1')).toBe(1);
    expect(optionForKey(opts, 'x')).toBe(-1);
  });

  it('labels tags', () => {
    expect(tagLabel(undefined)).toBe('Not inspected');
    expect(tagLabel({ kind: 'ok' })).toBe('Looks OK');
    expect(tagLabel({ kind: 'violation', violationId: 'E-GFCI' })).toBe('UIC 210.8 No GFCI protection near water');
  });
});
