import type { NodeFlowNode } from "@repo/shared";

/** Node types that can be searched and filtered in the node search overlay. */
export type NodeFlowNodeType = NodeFlowNode["type"];

export const NODE_FLOW_SEARCH_TYPES = [
  "image",
  "video",
  "text",
  "audio",
] as const satisfies readonly NodeFlowNodeType[];

export interface NodeFlowSearchTextMatch {
  title: boolean;
  prompt: boolean;
}

export interface NodeFlowSearchResult {
  node: NodeFlowNode;
  /** The node title contains the query. */
  titleMatch: boolean;
  /** The node prompt contains the query. */
  promptMatch: boolean;
  /** Prompt excerpt around the first match, with leading/trailing ellipses. */
  promptSnippet: string | null;
  /** Document order, used to keep equal-rank results stable. */
  order: number;
}

export interface NodeFlowSearchSegment {
  text: string;
  match: boolean;
}

export type NodeFlowSearchEscapeStep = "clear-query" | "clear-types" | "close";

const TITLE_RANK = 0;
const PROMPT_RANK = 1;
const UNMATCHED_RANK = 2;
const SNIPPET_CONTEXT_BEFORE = 24;
const SNIPPET_CONTEXT_AFTER = 40;

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase();
}

/** Case-insensitive substring search over a node title and its draft prompt. */
export function matchNodeText(
  node: Pick<NodeFlowNode, "title" | "draft">,
  query: string,
): NodeFlowSearchTextMatch {
  const needle = normalizeQuery(query);
  if (!needle) return { title: false, prompt: false };
  return {
    title: node.title.toLowerCase().includes(needle),
    prompt: node.draft.prompt.toLowerCase().includes(needle),
  };
}

/** Empty type list means "all types"; otherwise the node type must be selected. */
export function matchNodeType(
  node: Pick<NodeFlowNode, "type">,
  types: readonly NodeFlowNodeType[],
): boolean {
  return types.length === 0 || types.includes(node.type);
}

/** Prompt excerpt around the first query match. Returns null when the prompt does not match. */
export function getPromptMatchSnippet(
  prompt: string,
  query: string,
  options: { before?: number; after?: number } = {},
): string | null {
  const needle = normalizeQuery(query);
  if (!needle) return null;
  const index = prompt.toLowerCase().indexOf(needle);
  if (index === -1) return null;
  const before = Math.max(0, Math.trunc(options.before ?? SNIPPET_CONTEXT_BEFORE));
  const after = Math.max(0, Math.trunc(options.after ?? SNIPPET_CONTEXT_AFTER));
  const start = Math.max(0, index - before);
  const end = Math.min(prompt.length, index + needle.length + after);
  const excerpt = prompt.slice(start, end).replace(/\s+/g, " ").trim();
  if (!excerpt) return prompt.slice(index, index + needle.length);
  return `${start > 0 ? "…" : ""}${excerpt}${end < prompt.length ? "…" : ""}`;
}

/** Splits text into plain and matched segments so the component can highlight hits. */
export function splitNodeSearchMatch(
  text: string,
  query: string,
): readonly NodeFlowSearchSegment[] {
  const needle = normalizeQuery(query);
  if (!needle) return [{ text, match: false }];
  const segments: NodeFlowSearchSegment[] = [];
  const lower = text.toLowerCase();
  let cursor = 0;
  let index = lower.indexOf(needle, cursor);
  while (index !== -1) {
    if (index > cursor) segments.push({ text: text.slice(cursor, index), match: false });
    segments.push({ text: text.slice(index, index + needle.length), match: true });
    cursor = index + needle.length;
    index = lower.indexOf(needle, cursor);
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments.length > 0 ? segments : [{ text, match: false }];
}

function searchRank(match: NodeFlowSearchTextMatch): number {
  if (match.title) return TITLE_RANK;
  if (match.prompt) return PROMPT_RANK;
  return UNMATCHED_RANK;
}

/**
 * Filters and ranks nodes for the search overlay without mutating the input.
 *
 * Rules:
 * - Empty query keeps every type-matching node in document order.
 * - Title matches rank before prompt-only matches; equal ranks keep document order.
 * - An empty type list means all types; selected types are matched exactly.
 */
export function queryNodes(
  nodes: readonly NodeFlowNode[],
  query: string,
  types: readonly NodeFlowNodeType[] = [],
): readonly NodeFlowSearchResult[] {
  const hasQuery = normalizeQuery(query).length > 0;
  const results: NodeFlowSearchResult[] = [];
  for (const [order, node] of nodes.entries()) {
    if (!matchNodeType(node, types)) continue;
    const match = matchNodeText(node, query);
    if (hasQuery && !match.title && !match.prompt) continue;
    results.push({
      node,
      titleMatch: match.title,
      promptMatch: match.prompt,
      promptSnippet: match.prompt ? getPromptMatchSnippet(node.draft.prompt, query) : null,
      order,
    });
  }
  if (!hasQuery) return results;
  return [...results].sort((left, right) => {
    const rank =
      searchRank({ title: left.titleMatch, prompt: left.promptMatch }) -
      searchRank({
        title: right.titleMatch,
        prompt: right.promptMatch,
      });
    return rank === 0 ? left.order - right.order : rank;
  });
}

/** Wraps a highlight index; returns 0 for empty lists and clamps out-of-range input. */
export function computeNextIndex(current: number, delta: number, length: number): number {
  if (!Number.isFinite(length) || length <= 0) return 0;
  const size = Math.max(1, Math.trunc(length));
  const base = Number.isFinite(current) ? Math.trunc(current) : 0;
  const normalized = ((base % size) + size) % size;
  const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  return (((normalized + step) % size) + size) % size;
}

/**
 * Layered Escape: clear the query first, then the type filter, only then close the overlay.
 */
export function getSearchEscapeStep(state: {
  query: string;
  activeTypes: readonly NodeFlowNodeType[];
}): NodeFlowSearchEscapeStep {
  if (state.query.trim().length > 0) return "clear-query";
  if (state.activeTypes.length > 0) return "clear-types";
  return "close";
}

/** Toggles one selected type, keeping the canonical filter order. */
export function toggleSearchType(
  activeTypes: readonly NodeFlowNodeType[],
  type: NodeFlowNodeType,
): readonly NodeFlowNodeType[] {
  const selected = new Set(activeTypes);
  if (selected.has(type)) selected.delete(type);
  else selected.add(type);
  return NODE_FLOW_SEARCH_TYPES.filter((candidate) => selected.has(candidate));
}

/** Optional thumbnail for a node-search result row (HI04 follow-up subset). */
export interface NodeFlowSearchThumbnail {
  kind: "image" | "video";
  url: string;
}

/** Image/video nodes with committed media get a thumbnail; text/audio and media-less nodes do not. */
export function getNodeFlowSearchThumbnail(
  node: Pick<NodeFlowNode, "type" | "media">,
): NodeFlowSearchThumbnail | null {
  if (node.type !== "image" && node.type !== "video") return null;
  const url = node.media?.url;
  return url ? { kind: node.type, url } : null;
}

const TYPE_LABEL_KEYS = {
  image: "nodeSearch.typeImage",
  video: "nodeSearch.typeVideo",
  text: "nodeSearch.typeText",
  audio: "nodeSearch.typeAudio",
  playlist: "nodeSearch.typePlaylist",
} as const satisfies Record<NodeFlowNodeType, string>;

/** i18n key for a search type label (shared by filters and result rows). */
export function getNodeFlowSearchTypeLabelKey(type: NodeFlowNodeType): string {
  return TYPE_LABEL_KEYS[type];
}
