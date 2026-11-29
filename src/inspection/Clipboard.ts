// Pure tagging state: what the inspector has written down for each inspectable. No DOM or three.js.
import { getViolation, type Trade } from '../data/codebook';

export type Tag = { kind: 'ok' } | { kind: 'violation'; violationId: string };

export interface ClipboardItem {
  id: string;
  trade: Trade;
}

export interface ClipboardSummary {
  total: number;
  tagged: number;
  ok: number;
  cited: number;
}

export function sameTag(a: Tag | undefined, b: Tag | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  if (a.kind === 'ok' || b.kind === 'ok') return a.kind === b.kind;
  return a.violationId === b.violationId;
}

export class Clipboard {
  private readonly items: Map<string, ClipboardItem>;
  private readonly tags = new Map<string, Tag>();
  private locked = false;

  constructor(items: readonly ClipboardItem[]) {
    this.items = new Map(items.map((i) => [i.id, i]));
    if (this.items.size !== items.length) throw new Error('duplicate inspectable id on clipboard');
  }

  /** True once the report is submitted; tags can no longer change. */
  get isLocked(): boolean {
    return this.locked;
  }

  get(id: string): Tag | undefined {
    return this.tags.get(id);
  }

  /** Sets (or replaces) the tag for an item. Throws on unknown items, unknown violations, or a wrong trade. */
  set(id: string, tag: Tag): void {
    const item = this.requireItem(id);
    if (tag.kind === 'violation') {
      const v = getViolation(tag.violationId);
      if (!v) throw new Error(`unknown violation: ${tag.violationId}`);
      if (v.trade !== item.trade) throw new Error(`${v.id} is ${v.trade}, but ${id} is ${item.trade}`);
    }
    this.assertUnlocked();
    this.tags.set(id, tag.kind === 'ok' ? { kind: 'ok' } : { kind: 'violation', violationId: tag.violationId });
  }

  clear(id: string): void {
    this.requireItem(id);
    this.assertUnlocked();
    this.tags.delete(id);
  }

  /** Freezes the tags (called when the report is submitted). */
  lock(): void {
    this.locked = true;
  }

  /** All tags, in the order items were given to the constructor. */
  entries(): [string, Tag][] {
    const out: [string, Tag][] = [];
    for (const id of this.items.keys()) {
      const t = this.tags.get(id);
      if (t) out.push([id, t]);
    }
    return out;
  }

  summary(): ClipboardSummary {
    let ok = 0;
    let cited = 0;
    for (const t of this.tags.values()) {
      if (t.kind === 'ok') ok++;
      else cited++;
    }
    return { total: this.items.size, tagged: ok + cited, ok, cited };
  }

  private requireItem(id: string): ClipboardItem {
    const item = this.items.get(id);
    if (!item) throw new Error(`unknown inspectable: ${id}`);
    return item;
  }

  private assertUnlocked(): void {
    if (this.locked) throw new Error('the report has been submitted; tags are final');
  }
}
