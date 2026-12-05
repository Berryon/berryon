/**
 * XML Response Parser
 * Parses structured XML output from LLM responses into JS objects.
 * Used for all LLM → structured data endpoints (storyboard tables, assets, script parsing).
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

/**
 * Extract all occurrences of a tag, returning both attributes and inner content.
 */
export function extractAllTags(
  xml: string,
  tagName: string,
): { attrs: Record<string, string>; content: string }[] {
  const results: { attrs: Record<string, string>; content: string }[] = [];

  // Match open/close tags
  const openCloseRegex = new RegExp(`<${tagName}(\\s[^>]*)?>([\\s\\S]*?)</${tagName}>`, "g");
  for (const m of xml.matchAll(openCloseRegex)) {
    results.push({
      attrs: parseAttrs(m[1] || ""),
      content: m[2].trim(),
    });
  }

  // Match self-closing tags
  const selfCloseRegex = new RegExp(`<${tagName}(\\s[^>]*?)\\s*/>`, "g");
  for (const m of xml.matchAll(selfCloseRegex)) {
    results.push({
      attrs: parseAttrs(m[1] || ""),
      content: "",
    });
  }

  return results;
}

/**
 * Extract the text content of a child tag (first occurrence).
 * Returns empty string if not found.
 */
export function getChildText(xml: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`);
  const match = xml.match(regex);
  return match ? match[1].trim() : "";
}

/**
 * Parse key="value" attribute pairs from an attribute string.
 */
function parseAttrs(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const m of attrString.matchAll(/(\w+)="([^"]*)"/g)) {
    attrs[m[1]] = m[2];
  }
  return attrs;
}

/**
 * Strip markdown code block wrappers if present.
 * LLMs sometimes wrap XML in ```xml ... ``` blocks.
 */
export function stripCodeBlock(text: string): string {
  const match = text.match(/```(?:xml)?\s*([\s\S]*?)```/);
  return match ? match[1].trim() : text.trim();
}
