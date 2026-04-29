/**
 * XML Message Parser
 * Extracts <message> tags from LLM text output for streaming chat text.
 * All other actions are handled via tool_use.
 */

export interface ParsedMessage {
  _type: "message";
  text: string;
}

export interface ExtractedMessagePayload {
  messages: ParsedMessage[];
  outsideText: string;
}

/**
 * Parse <message> tags from LLM text output.
 * Only returns fully-closed tags (truncation safe).
 */
export function parseMessages(text: string): ParsedMessage[] {
  if (!text) return [];

  const results: ParsedMessage[] = [];
  const regex = /<message>([\s\S]*?)<\/message>/g;
  let m = regex.exec(text);

  while (m !== null) {
    results.push({ _type: "message", text: m[1] });
    m = regex.exec(text);
  }

  return results;
}

/**
 * Extract both closed <message> tags and any remaining human-readable text outside them.
 * This is intentionally forgiving because some providers only partially follow the XML contract.
 */
export function extractMessagePayload(text: string): ExtractedMessagePayload {
  const messages = parseMessages(text);
  if (!text) {
    return { messages, outsideText: "" };
  }

  const outsideText = text
    .replace(/<message>[\s\S]*?<\/message>/g, "")
    .replace(/<\/?[a-z_]+[^>]*>/gi, "")
    .trim();

  return { messages, outsideText };
}

// Backward compat aliases
export type ParsedXMLAction = ParsedMessage;
export const parseXMLActions = parseMessages;
