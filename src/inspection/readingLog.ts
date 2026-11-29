// Pure record of the tool readings taken on each item. Re-using a tool on an item replaces its earlier reading.
import { TOOL_IDS, type Reading, type ToolId } from './tools/types';

export class ReadingLog {
  private readonly byItem = new Map<string, Map<ToolId, Reading>>();

  record(itemId: string, reading: Reading): void {
    let m = this.byItem.get(itemId);
    if (!m) {
      m = new Map();
      this.byItem.set(itemId, m);
    }
    m.set(reading.tool, reading);
  }

  /** The item's readings in tool order (tape, tester, level, flashlight). */
  get(itemId: string): Reading[] {
    const m = this.byItem.get(itemId);
    if (!m) return [];
    return TOOL_IDS.flatMap((t) => {
      const r = m.get(t);
      return r ? [r] : [];
    });
  }

  has(itemId: string, tool: ToolId): boolean {
    return this.byItem.get(itemId)?.has(tool) ?? false;
  }
}
