import { flashlight } from './flashlight';
import { level } from './level';
import { outletTester } from './outletTester';
import { tapeMeasure } from './tapeMeasure';
import type { Tool, ToolContext, ToolId, ToolResult } from './types';

export const TOOLS: Record<ToolId, Tool> = {
  tape: tapeMeasure,
  tester: outletTester,
  level,
  flashlight,
};

export function useTool(id: ToolId, ctx: ToolContext): ToolResult {
  return TOOLS[id].use(ctx);
}

