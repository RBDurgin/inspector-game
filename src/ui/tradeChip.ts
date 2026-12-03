// A small colored square with the trade's letter (F, E, P), shown wherever an item is named: the aim prompt and the
// report. The colors match the clipboard's trade badge and the briefing's trade columns.
import { TRADE_NAMES, TRADE_PREFIX, type Trade } from '../data/codebook';

export function tradeChip(trade: Trade): HTMLSpanElement {
  const chip = document.createElement('span');
  chip.className = `trade-chip trade-${trade}`;
  chip.textContent = TRADE_PREFIX[trade].charAt(0);
  chip.title = TRADE_NAMES[trade];
  chip.setAttribute('aria-label', TRADE_NAMES[trade]);
  return chip;
}
