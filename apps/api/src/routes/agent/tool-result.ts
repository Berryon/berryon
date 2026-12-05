export interface UntrustedToolUseCall {
  toolUseId: string;
  name: string;
  input: unknown;
}

export interface ToolUseAction extends UntrustedToolUseCall {
  input: Record<string, unknown>;
}

/**
 * Build a tool_result content string for the next turn.
 * Feedback is correlated by tool call id so repeated calls to the same tool cannot share results.
 */
export function buildToolResult(
  tool: ToolUseAction,
  resultTexts: Array<{ toolCallId: string; text: string }>,
): string {
  const relevantTexts = resultTexts
    .filter((result) => result.toolCallId === tool.toolUseId)
    .map((result) => result.text);

  if (relevantTexts.length > 0) {
    return relevantTexts.join("\n");
  }
  return `Tool ${tool.name} executed successfully.`;
}
