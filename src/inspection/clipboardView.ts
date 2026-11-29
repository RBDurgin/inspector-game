// Pure view model for the clipboard panel: the options shown for an item and keyboard navigation.
import { getViolation, violationsForTrade, type Trade, type Violation } from '../data/codebook';
import { sameTag, type Tag } from './Clipboard';

export interface ClipboardOption {
  tag: Tag;
  /** Shortcut key label: "0" for Looks OK, "1"–"9" for the first nine violations. */
  key: string | null;
  violation: Violation | null;
}

/** "Looks OK" first, then every violation of the item's trade in codebook order. */
export function clipboardOptions(trade: Trade): ClipboardOption[] {
  const ok: ClipboardOption = { tag: { kind: 'ok' }, key: '0', violation: null };
  const cites = violationsForTrade(trade).map(
    (v, i): ClipboardOption => ({
      tag: { kind: 'violation', violationId: v.id },
      key: i < 9 ? String(i + 1) : null,
      violation: v,
    }),
  );
  return [ok, ...cites];
}

/** Index of the option matching the current tag, or 0 (Looks OK) when untagged. */
export function initialSelection(options: readonly ClipboardOption[], current: Tag | undefined): number {
  const i = options.findIndex((o) => sameTag(o.tag, current));
  return i < 0 ? 0 : i;
}

/** Moves the selection by `delta`, wrapping around the list. */
export function moveSelection(index: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (((index + delta) % length) + length) % length;
}

/** Index of the option bound to a shortcut key, or -1. */
export function optionForKey(options: readonly ClipboardOption[], key: string): number {
  return options.findIndex((o) => o.key === key);
}

/** Short text for a tag, as shown in the HUD prompt and on the panel. */
export function tagLabel(tag: Tag | undefined): string {
  if (!tag) return 'Not inspected';
  if (tag.kind === 'ok') return 'Looks OK';
  const v = getViolation(tag.violationId);
  return v ? `${v.section} ${v.title}` : tag.violationId;
}
