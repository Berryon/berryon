/**
 * XML Message Parser
 * Extracts <message> tags from LLM text output for streaming chat text.
 * All other actions are handled via tool_use.
 */

export interface ParsedMessage {
  _type: "message";
  text: string;
}

/**
 * Parse <message> tags from LLM text output.
 * Only returns fully-closed tags (truncation safe).
 */
export function parseMessages(text: string): ParsedMessage[] {
  if (!text) return [];

  const results: ParsedMessage[] = [];
  const regex = /<message>([\s\S]*?)<\/message>/g;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(text)) !== null) {
    results.push({ _type: "message", text: m[1] });
  }

  return results;
}

// Backward compat aliases
export type ParsedXMLAction = ParsedMessage;
export const parseXMLActions = parseMessages;
