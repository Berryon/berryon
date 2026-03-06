/**
 * XML Action Parser
 * Regex-based parser that extracts structured actions from LLM text output.
 * Supports self-closing and open/close XML tags with attributes and CDATA content.
 */

// --- Tag type definitions ---

const KNOWN_TAGS = [
  "message",
  "create_script",
  "update_script",
  "create_character_card",
  "update_character_card",
  "move_shape",
  "delete_shape",
  "select_shape",
  "arrange_shapes",
  "done",
] as const;

type KnownTag = (typeof KNOWN_TAGS)[number];

// --- Parsed action types (discriminated union on _type) ---

type MessageAction = { _type: "message"; text: string };

type CreateScriptAction = { _type: "create_script"; title?: string; content: string };

type UpdateScriptAction = {
  _type: "update_script";
  shapeId: string;
  title?: string;
  content?: string;
};

type CreateCharacterCardAction = {
  _type: "create_character_card";
  name: string;
  description?: string;
  tags?: string[];
};

type UpdateCharacterCardAction = {
  _type: "update_character_card";
  shapeId: string;
  name?: string;
  description?: string;
  tags?: string[];
};

type MoveShapeAction = { _type: "move_shape"; shapeId: string; x: number; y: number };

type DeleteShapeAction = { _type: "delete_shape"; shapeId: string };

type SelectShapeAction = { _type: "select_shape"; shapeIds: string[] };

type ArrangeShapesAction = {
  _type: "arrange_shapes";
  layout: string;
  gap?: number;
  positions: { shapeId: string; x: number; y: number }[];
};

type DoneAction = { _type: "done"; value: boolean };

export type ParsedXMLAction =
  | MessageAction
  | CreateScriptAction
  | UpdateScriptAction
  | CreateCharacterCardAction
  | UpdateCharacterCardAction
  | MoveShapeAction
  | DeleteShapeAction
  | SelectShapeAction
  | ArrangeShapesAction
  | DoneAction;

// --- Attribute parsing ---

/**
 * Extract all key="value" pairs from an attribute string.
 */
function parseAttributes(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /(\w+)="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(attrString)) !== null) {
    attrs[m[1]] = m[2];
  }
  return attrs;
}

/**
 * Extract CDATA content or return raw text content.
 * Strips CDATA wrapper even if surrounded by whitespace/newlines.
 */
function extractContent(raw: string): string {
  const trimmed = raw.trim();
  const cdataMatch = trimmed.match(/^<!\[CDATA\[([\s\S]*)\]\]>$/);
  if (cdataMatch) {
    return cdataMatch[1];
  }
  return raw;
}

/**
 * Parse nested <pos> tags from arrange_shapes content.
 */
function parsePositions(content: string): { shapeId: string; x: number; y: number }[] {
  const positions: { shapeId: string; x: number; y: number }[] = [];
  const posRegex = /<pos\s+([^/>]*)\/?>/g;
  let m: RegExpExecArray | null;
  while ((m = posRegex.exec(content)) !== null) {
    const attrs = parseAttributes(m[1]);
    if (attrs.shapeId && attrs.x !== undefined && attrs.y !== undefined) {
      positions.push({
        shapeId: attrs.shapeId,
        x: Number(attrs.x),
        y: Number(attrs.y),
      });
    }
  }
  return positions;
}

// --- Tag-specific builders ---

function buildAction(
  tag: KnownTag,
  attrs: Record<string, string>,
  content?: string,
): ParsedXMLAction | null {
  switch (tag) {
    case "message":
      return { _type: "message", text: content ?? "" };

    case "create_script": {
      const action: CreateScriptAction = {
        _type: "create_script",
        content: content ? extractContent(content) : "",
      };
      if (attrs.title) action.title = attrs.title;
      return action;
    }

    case "update_script": {
      const action: UpdateScriptAction = {
        _type: "update_script",
        shapeId: attrs.shapeId,
      };
      if (attrs.title) action.title = attrs.title;
      if (content) action.content = extractContent(content);
      return action;
    }

    case "create_character_card": {
      const action: CreateCharacterCardAction = {
        _type: "create_character_card",
        name: attrs.name,
      };
      if (attrs.description) action.description = attrs.description;
      if (attrs.tags) action.tags = attrs.tags.split(",").map((t) => t.trim());
      return action;
    }

    case "update_character_card": {
      const action: UpdateCharacterCardAction = {
        _type: "update_character_card",
        shapeId: attrs.shapeId,
      };
      if (attrs.name) action.name = attrs.name;
      if (attrs.description) action.description = attrs.description;
      if (attrs.tags) action.tags = attrs.tags.split(",").map((t) => t.trim());
      return action;
    }

    case "move_shape":
      return {
        _type: "move_shape",
        shapeId: attrs.shapeId,
        x: Number(attrs.x),
        y: Number(attrs.y),
      };

    case "delete_shape":
      return {
        _type: "delete_shape",
        shapeId: attrs.shapeId,
      };

    case "select_shape":
      return {
        _type: "select_shape",
        shapeIds: (attrs.shapeIds || "").split(",").map((id) => id.trim()),
      };

    case "arrange_shapes": {
      const action: ArrangeShapesAction = {
        _type: "arrange_shapes",
        layout: attrs.layout,
        positions: content ? parsePositions(content) : [],
      };
      if (attrs.gap) action.gap = Number(attrs.gap);
      return action;
    }

    case "done":
      return {
        _type: "done",
        value: attrs.value === "true",
      };

    default:
      return null;
  }
}

// --- Main parser ---

const knownTagSet = new Set<string>(KNOWN_TAGS);

/**
 * Parse XML action tags from LLM text output.
 *
 * Matches:
 * - Self-closing tags: <tag attr="val" />
 * - Open/close tags: <tag attr="val">content</tag>
 *
 * Only fully-closed tags are returned (truncation safe).
 * Results are sorted by position in the original text.
 */
export function parseXMLActions(text: string): ParsedXMLAction[] {
  if (!text) return [];

  const results: { index: number; action: ParsedXMLAction }[] = [];

  // Match self-closing tags: <tagName attr1="val1" ... />
  const selfClosingRegex = /<(\w+)\s+((?:[^>]*?))\s*\/>/g;
  let m: RegExpExecArray | null;

  while ((m = selfClosingRegex.exec(text)) !== null) {
    const tag = m[1];
    if (!knownTagSet.has(tag)) continue;
    const attrs = parseAttributes(m[2]);
    const action = buildAction(tag as KnownTag, attrs);
    if (action) {
      results.push({ index: m.index, action });
    }
  }

  // Match open/close tags: <tagName attrs>content</tagName>
  // Use a pattern per known tag to avoid greedy issues across different tag types
  for (const tag of KNOWN_TAGS) {
    const openCloseRegex = new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g");
    while ((m = openCloseRegex.exec(text)) !== null) {
      const attrString = m[1] || "";
      const content = m[2];
      const attrs = parseAttributes(attrString);
      const action = buildAction(tag, attrs, content);
      if (action) {
        results.push({ index: m.index, action });
      }
    }
  }

  // Sort by position in original text
  results.sort((a, b) => a.index - b.index);

  return results.map((r) => r.action);
}
