export interface ToolUseAction {
  toolUseId: string;
  name: string;
  input: Record<string, unknown>;
}

/**
 * Build a tool_result content string for the next turn.
 * Generation tools push "[tool_name] taskId=..." into extraTexts; match by prefix.
 */
export function buildToolResult(tool: ToolUseAction, extraTexts: string[]): string {
  const prefix = `[${tool.name}]`;
  const relevantTexts = extraTexts.filter((t) => t.startsWith(prefix));

  if (relevantTexts.length > 0) {
    return relevantTexts.join("\n");
  }
  return `Tool ${tool.name} executed successfully.`;
}
