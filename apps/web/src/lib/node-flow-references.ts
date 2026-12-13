import type {
  NodeFlowDocument,
  NodeFlowMedia,
  NodeFlowNode,
  NodeFlowPromptPart,
  NodeFlowRunRecord,
} from "@repo/shared";

type Edge = NodeFlowDocument["edges"][number];
export interface NodeFlowReference {
  edgeId: string;
  nodeId: string;
  type: NodeFlowNode["type"] | null;
  title: string;
  media: NodeFlowMedia | null;
  text?: string;
  number: number;
}

export interface NodeFlowTextInput {
  nodeId: string;
  text: string;
}

export function getNodeFlowReferences(
  document: NodeFlowDocument,
  nodeId: string,
): NodeFlowReference[] {
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const counts = new Map<NodeFlowReference["type"], number>();
  return document.edges
    .filter((edge) => edge.target === nodeId)
    .map((edge, index) => ({ edge, index }))
    .sort((a, b) => (a.edge.order ?? Infinity) - (b.edge.order ?? Infinity) || a.index - b.index)
    .map(({ edge }) => {
      const source = nodes.get(edge.source);
      const type = source?.type ?? null;
      const number = (counts.get(type) ?? 0) + 1;
      counts.set(type, number);
      return {
        edgeId: edge.id,
        nodeId: edge.source,
        type,
        title: source?.title ?? "",
        media: source?.media ?? null,
        ...(type === "text" && { text: source?.text ?? "" }),
        number,
      };
    });
}

export function getFrozenNodeFlowReferences(
  document: NodeFlowDocument,
  run: Pick<NodeFlowRunRecord, "inputs" | "textInputs">,
): NodeFlowReference[] {
  const titles = new Map(document.nodes.map((node) => [node.id, node.title]));
  const counts = new Map<NodeFlowReference["type"], number>();
  return [
    ...run.inputs.map(({ nodeId, mediaType, media }) => ({
      nodeId,
      type: mediaType ?? "image",
      media,
    })),
    ...(run.textInputs ?? []).map(({ nodeId, text }) => ({
      nodeId,
      type: "text" as const,
      text,
      media: null,
    })),
  ].map((input) => {
    const number = (counts.get(input.type) ?? 0) + 1;
    counts.set(input.type, number);
    return {
      ...input,
      title: titles.get(input.nodeId) ?? "",
      edgeId: `frozen-${input.nodeId}`,
      number,
    };
  });
}

export function getNodeFlowUpstreamText(document: NodeFlowDocument, nodeId: string) {
  return getNodeFlowReferences(document, nodeId)
    .filter((ref) => ref.type === "text")
    .map((ref) => ref.text?.trim())
    .filter(Boolean)
    .join("\n\n");
}

export interface NodeFlowAssetReference {
  assetId: string;
  title: string;
  media: NodeFlowMedia;
}

/**
 * RF10 execution contract: the effective asset references are prompt asset parts whose media URL
 * is not already supplied by an ordered edge input, deduped by URL in prompt order. The returned
 * media uses the asset id as its media id so a run snapshot stays self-describing.
 */
export function getNodeFlowAssetReferences(
  draft: Pick<NodeFlowNode["draft"], "promptParts">,
  references: readonly NodeFlowReference[],
): NodeFlowAssetReference[] {
  const seenUrls = new Set<string>();
  for (const reference of references) {
    if (reference.type === "image" && reference.media) seenUrls.add(reference.media.url);
  }
  const assets: NodeFlowAssetReference[] = [];
  for (const part of draft.promptParts ?? []) {
    if (part.type !== "asset" || seenUrls.has(part.media.url)) continue;
    seenUrls.add(part.media.url);
    assets.push({
      assetId: part.assetId,
      title: part.title,
      media: { ...part.media, id: part.assetId },
    });
  }
  return assets;
}

export function getNodeFlowPromptParts(node: Pick<NodeFlowNode, "draft">): NodeFlowPromptPart[] {
  return node.draft.promptParts ?? [{ type: "text", text: node.draft.prompt }];
}

export function projectNodeFlowPrompt(
  draft: Pick<NodeFlowNode["draft"], "prompt" | "promptParts">,
  references: readonly NodeFlowReference[],
  options: { checkLength?: boolean } = {},
): { prompt: string; referenceImages: string[]; textInputs: NodeFlowTextInput[] } {
  const referenceImages: string[] = [];
  const numbers = new Map<string, number>();
  const addImage = (url: string) => {
    if (numbers.has(url)) return;
    referenceImages.push(url);
    numbers.set(url, referenceImages.length);
  };
  for (const reference of references) {
    if (reference.type === "image" && reference.media) addImage(reference.media.url);
  }
  const textInputs: NodeFlowTextInput[] = [];
  for (const reference of references) {
    if (reference.type !== "text") continue;
    const trimmed = reference.text?.trim();
    if (trimmed) textInputs.push({ nodeId: reference.nodeId, text: trimmed });
  }
  const byNode = new Map(references.map((reference) => [reference.nodeId, reference]));
  const inlinedTextNodes = new Set<string>();
  let localPrompt = draft.prompt;
  if (draft.promptParts !== undefined) {
    for (const part of draft.promptParts) {
      if (part.type === "asset") addImage(part.media.url);
    }
    localPrompt = draft.promptParts
      .map((part) => {
        if (part.type === "text") return part.text;
        if (part.type === "asset") return `{{Image ${numbers.get(part.media.url)}}}`;
        if (part.type === "image-slot") {
          const reference = references.find(
            (item) => item.type === "image" && item.number === part.number,
          );
          const number = reference?.media ? numbers.get(reference.media.url) : part.number;
          return `{{Image ${number}}}`;
        }
        const reference = byNode.get(part.nodeId);
        if (!reference || reference.type === null) throw new Error("missingReference");
        if (reference.type === "text") {
          inlinedTextNodes.add(reference.nodeId);
          return reference.text ?? "";
        }
        if (reference.type !== "image") throw new Error("unsupportedInputType");
        const number = reference.media ? numbers.get(reference.media.url) : reference.number;
        return `{{Image ${number}}}`;
      })
      .join("");
  }
  const unreferencedTexts = textInputs
    .filter((entry) => !inlinedTextNodes.has(entry.nodeId))
    .map((entry) => entry.text);
  const combinedPrefix = unreferencedTexts.join("\n\n");
  const prompt =
    combinedPrefix && localPrompt.trim()
      ? `${combinedPrefix}\n\n${localPrompt}`
      : combinedPrefix || localPrompt;
  if ((options.checkLength ?? true) && prompt.length > 12_000) throw new Error("promptTooLong");
  return { prompt, referenceImages, textInputs };
}

/** Invalid drafts should display a validation hint rather than throw during render. */
export function previewNodeFlowPrompt(
  draft: Pick<NodeFlowNode["draft"], "prompt" | "promptParts">,
  references: readonly NodeFlowReference[],
) {
  try {
    return { ...projectNodeFlowPrompt(draft, references), error: null };
  } catch (error) {
    return {
      prompt: "",
      referenceImages: [],
      error: error instanceof Error ? error.message : "missingReference",
    };
  }
}

export function projectNodeFlowImagePrompt(
  draft: Pick<NodeFlowNode["draft"], "prompt" | "promptParts">,
  references: readonly NodeFlowReference[],
): { prompt: string; referenceImages: string[] } {
  const { prompt, referenceImages } = projectNodeFlowPrompt(draft, references);
  return { prompt, referenceImages };
}

export function serializeNodeFlowPrompt(
  parts: readonly NodeFlowPromptPart[],
  references: readonly NodeFlowReference[],
): string {
  return projectNodeFlowImagePrompt({ prompt: "", promptParts: [...parts] }, references).prompt;
}

export function resolveNodeFlowPrompt(document: NodeFlowDocument, nodeId: string): string {
  const node = document.nodes.find((item) => item.id === nodeId);
  if (!node) throw new Error("missingReference");
  if (node.draft.promptParts === undefined) return node.draft.prompt;
  return serializeNodeFlowPrompt(node.draft.promptParts, getNodeFlowReferences(document, nodeId));
}

function reconcilePromptParts(
  parts: NodeFlowPromptPart[],
  references: readonly NodeFlowReference[],
  previousReferences?: readonly NodeFlowReference[],
): NodeFlowPromptPart[] {
  const linked = new Set(references.map((reference) => reference.nodeId));
  const filtered: NodeFlowPromptPart[] = [];
  let removedReference = false;
  for (const part of parts) {
    if (part.type === "reference") {
      removedReference = !linked.has(part.nodeId);
      if (!removedReference) filtered.push(part);
      continue;
    }
    if (part.type === "image-slot") {
      const source = previousReferences?.find(
        (reference) => reference.type === "image" && reference.number === part.number,
      );
      const retained =
        source &&
        references.find(
          (reference) => reference.type === "image" && reference.nodeId === source.nodeId,
        );
      removedReference = !!source && !retained;
      if (!removedReference)
        filtered.push(
          retained && retained.number !== part.number ? { ...part, number: retained.number } : part,
        );
      continue;
    }
    if (part.type === "asset") {
      removedReference = false;
      filtered.push(part);
      continue;
    }
    // Attachment removal consumes only the chip's immediately trailing ASCII space.
    const text = removedReference && part.text.startsWith(" ") ? part.text.slice(1) : part.text;
    if (part.text.length) removedReference = false;
    filtered.push(text === part.text ? part : { ...part, text });
  }
  return filtered.length === parts.length && filtered.every((part, index) => part === parts[index])
    ? parts
    : filtered;
}

function syncNodePrompt(
  node: NodeFlowNode,
  document: NodeFlowDocument,
  previous?: NodeFlowDocument,
): NodeFlowNode {
  if (node.draft.promptParts === undefined) return node;
  const references = getNodeFlowReferences(document, node.id);
  const parts = reconcilePromptParts(
    node.draft.promptParts,
    references,
    previous && getNodeFlowReferences(previous, node.id),
  );
  const prompt = serializeNodeFlowPrompt(parts, references);
  if (parts === node.draft.promptParts && prompt === node.draft.prompt) return node;
  return { ...node, draft: { ...node.draft, prompt, promptParts: parts } };
}

export function reorderNodeFlowReferences(
  document: NodeFlowDocument,
  targetId: string,
  activeEdgeId: string,
  overEdgeId: string,
): NodeFlowDocument {
  if (activeEdgeId === overEdgeId) return document;
  const references = getNodeFlowReferences(document, targetId);
  const active = references.find((reference) => reference.edgeId === activeEdgeId);
  const over = references.find((reference) => reference.edgeId === overEdgeId);
  if (!active || !over) throw new Error("missingReference");
  if (active.type !== "image" || over.type !== "image") throw new Error("unsupportedInputType");
  const ordered = references.filter((reference) => reference.type === "image");
  const from = ordered.findIndex((reference) => reference.edgeId === activeEdgeId);
  const to = ordered.findIndex((reference) => reference.edgeId === overEdgeId);
  ordered.splice(to, 0, ordered.splice(from, 1)[0]);
  const orders = new Map(ordered.map((reference, index) => [reference.edgeId, index]));
  const edges = document.edges.map(
    (edge): Edge => (orders.has(edge.id) ? { ...edge, order: orders.get(edge.id)! } : edge),
  );
  const next = { ...document, edges };
  return {
    ...next,
    nodes: next.nodes.map((node) =>
      node.id === targetId ? syncNodePrompt(node, next, document) : node,
    ),
  };
}

/**
 * Appends one new reference edge while keeping the target's existing effective order stable.
 *
 * Edges created by canvas drag / the input-port menu carry no `order`, and unordered edges sort
 * after ordered ones. Assigning the raw incoming count to the new edge could therefore place it in
 * front of those edges, silently swapping start/end frames (VI04). Normalize every incoming edge to
 * its current effective order first, then append the new edge last.
 */
export function appendNodeFlowReferenceEdge(
  document: NodeFlowDocument,
  targetId: string,
  sourceId: string,
  id: string,
): NodeFlowDocument {
  const incoming = document.edges
    .map((edge, index) => ({ edge, index }))
    .filter(({ edge }) => edge.target === targetId)
    .sort(
      (left, right) =>
        (left.edge.order ?? Infinity) - (right.edge.order ?? Infinity) || left.index - right.index,
    );
  const orders = new Map(incoming.map(({ edge }, index) => [edge.id, index]));
  return {
    ...document,
    edges: [
      ...document.edges.map((edge) =>
        orders.has(edge.id) ? { ...edge, order: orders.get(edge.id) } : edge,
      ),
      { id, source: sourceId, target: targetId, order: incoming.length },
    ],
  };
}

export function removeMissingNodeFlowMentions(
  document: NodeFlowDocument,
  previous?: NodeFlowDocument,
): NodeFlowDocument {
  let changed = false;
  const nodes = document.nodes.map((node) => {
    const next = syncNodePrompt(node, document, previous);
    if (next !== node) changed = true;
    return next;
  });
  return changed ? { ...document, nodes } : document;
}
