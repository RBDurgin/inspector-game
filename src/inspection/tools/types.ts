/** The inspector's tools (number keys 1–4). M4 adds the Tool interface and the readings. */
export const TOOL_IDS = ['tape', 'tester', 'level', 'flashlight'] as const;
export type ToolId = (typeof TOOL_IDS)[number];

export const TOOL_NAMES: Record<ToolId, string> = {
  tape: 'Tape measure',
  tester: 'Outlet tester',
  level: 'Level',
  flashlight: 'Flashlight',
};
