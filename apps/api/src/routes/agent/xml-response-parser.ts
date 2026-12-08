/**
 * XML Response Parser
 * Parses structured XML output from LLM responses into JS objects.
 * Used for LLM → structured data endpoints.
 */

/**
 * Extract text content between a specific XML tag pair.
 * Returns the inner content (not including the tags themselves).
 */
export function extractTagContent(xml: string, tagName: string): string | null {
  const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)</${tagName}>`);
  const match = xml.match(regex);
  return match ? match[1].trim() : null;
}
