import { type NodeFlowPromptPart, nodeFlowPromptPartSchema } from "@repo/shared";
import type { JSONContent } from "@tiptap/core";
import { Fragment, type Schema, Slice } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { type NodeFlowReference, serializeNodeFlowPrompt } from "./node-flow-references";

export const MAX_PROMPT_LENGTH = 12_000;
export const MAX_PROMPT_PARTS = 1_000;
export const PROMPT_REFERENCE_NODE = "nodeFlowReference";
export const PROMPT_ASSET_NODE = "nodeFlowAsset";
export const PROMPT_IMAGE_SLOT_NODE = "nodeFlowImageSlot";

/** Only structured persisted parts create references. Legacy prompts are always literal text. */
export function normalizePromptParts(
  prompt: string,
  parts?: readonly NodeFlowPromptPart[],
): NodeFlowPromptPart[] {
  const input = parts ?? [{ type: "text" as const, text: prompt }];
  if (input.length > MAX_PROMPT_PARTS) throw new Error("promptTooManyParts");
  let textLength = 0;
  return input.map((part) => {
    if (part.type === "asset" || part.type === "image-slot")
      return nodeFlowPromptPartSchema.parse(part);
    if (part.type === "reference") {
      if (!part.nodeId || part.nodeId.length > 128) throw new Error("invalidReference");
      return { type: "reference", nodeId: part.nodeId };
    }
    textLength += part.text.length;
    if (textLength > MAX_PROMPT_LENGTH) throw new Error("promptTooLong");
    return { type: "text", text: part.text };
  });
}

export function promptPartsToDocument(
  prompt: string,
  parts?: readonly NodeFlowPromptPart[],
): JSONContent {
  const content: JSONContent[] = [];
  for (const part of normalizePromptParts(prompt, parts)) {
    if (part.type === "image-slot") {
      content.push({ type: PROMPT_IMAGE_SLOT_NODE, attrs: { number: part.number } });
      continue;
    }
    if (part.type === "asset") {
      const { type: _type, ...snapshot } = part;
      content.push({ type: PROMPT_ASSET_NODE, attrs: snapshot });
      continue;
    }
    if (part.type === "reference") {
      content.push({ type: PROMPT_REFERENCE_NODE, attrs: { nodeId: part.nodeId } });
      continue;
    }
    for (const [index, line] of part.text.split("\n").entries()) {
      if (index > 0) content.push({ type: "hardBreak" });
      if (line) content.push({ type: "text", text: line });
    }
  }
  return { type: "doc", content: [{ type: "paragraph", content }] };
}

export function documentToPromptParts(document: JSONContent): NodeFlowPromptPart[] {
  const parts: NodeFlowPromptPart[] = [];
  const addText = (text: string) => {
    if (!text) return;
    const previous = parts.at(-1);
    if (previous?.type === "text") previous.text += text;
    else parts.push({ type: "text", text });
  };
  const readInline = (node: JSONContent) => {
    if (node.type === "text") addText(node.text ?? "");
    else if (node.type === "hardBreak") addText("\n");
    else if (node.type === PROMPT_IMAGE_SLOT_NODE) {
      parts.push(
        nodeFlowPromptPartSchema.parse({ type: "image-slot", number: node.attrs?.number }),
      );
    } else if (node.type === PROMPT_REFERENCE_NODE && typeof node.attrs?.nodeId === "string") {
      parts.push({ type: "reference", nodeId: node.attrs.nodeId });
    } else if (node.type === PROMPT_ASSET_NODE) {
      const snapshot: Record<string, unknown> = { ...node.attrs, type: "asset" };
      if (snapshot.previewUrl === undefined) delete snapshot.previewUrl;
      parts.push(nodeFlowPromptPartSchema.parse(snapshot));
    }
  };
  for (const [index, block] of (document.content ?? []).entries()) {
    if (index > 0) addText("\n\n");
    if (block.type === "paragraph") block.content?.forEach(readInline);
  }
  return normalizePromptParts("", parts);
}

/** Match source PM plain-text paste: newline groups become paragraph boundaries, never HTML. */
export function createPromptPasteSlice(schema: Schema, text: string): Slice {
  const lines = text.split(/(?:\r\n?|\n)+/);
  normalizePromptParts(lines.join("\n\n"));
  const paragraphs = lines.map((line) =>
    schema.nodes.paragraph.create(null, line ? schema.text(line) : null),
  );
  return Slice.maxOpen(Fragment.fromArray(paragraphs));
}

/** Apply external graph edits without replacing unchanged content or erasing its undo mapping. */
export function createPromptSyncTransaction(
  state: EditorState,
  incoming: JSONContent,
): Transaction | null {
  const base = state.tr;
  const targetParts = documentToPromptParts(incoming);
  const targetKey = JSON.stringify(targetParts);
  if (JSON.stringify(documentToPromptParts(base.doc.toJSON())) === targetKey) {
    return base.docChanged ? base.setMeta("addToHistory", false) : null;
  }

  const retainedReferences = new Set(
    targetParts.flatMap((part) => (part.type === "reference" ? [part.nodeId] : [])),
  );
  const retainedSlots = new Map<number, number>();
  for (const part of targetParts) {
    if (part.type === "image-slot")
      retainedSlots.set(part.number, (retainedSlots.get(part.number) ?? 0) + 1);
  }
  const removals: { from: number; to: number }[] = [];
  base.doc.descendants((node, position) => {
    if (node.type.name === PROMPT_IMAGE_SLOT_NODE) {
      const remaining = retainedSlots.get(node.attrs.number) ?? 0;
      if (remaining > 0) {
        retainedSlots.set(node.attrs.number, remaining - 1);
        return;
      }
    } else if (
      node.type.name !== PROMPT_REFERENCE_NODE ||
      retainedReferences.has(node.attrs.nodeId)
    )
      return;
    const after = position + node.nodeSize;
    const next = base.doc.nodeAt(after);
    const trailingSpace = next?.isText && next.text?.startsWith(" ") ? 1 : 0;
    removals.push({ from: position, to: after + trailingSpace });
  });
  const removal = base;
  for (const range of removals.reverse()) removal.delete(range.from, range.to);
  if (
    removal.docChanged &&
    JSON.stringify(documentToPromptParts(removal.doc.toJSON())) === targetKey
  ) {
    return removal.setMeta("addToHistory", false);
  }

  // A concurrent or unrelated external edit must match the supplied document exactly.
  // Replace only its differing interval, retaining the unchanged prefix/suffix step maps.
  const target = state.schema.nodeFromJSON(incoming);
  const fallback = state.tr;
  const start = fallback.doc.content.findDiffStart(target.content);
  const end = fallback.doc.content.findDiffEnd(target.content);
  if (start === null || end === null) return null;
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  return fallback
    .replace(start, end.a + overlap, target.slice(start, end.b + overlap))
    .setMeta("addToHistory", false);
}

/** Purely preview filtered PM changes; callers may reject before changing the live editor/history. */
export function previewPromptTransaction(
  state: EditorState,
  transaction: Transaction,
): EditorState | null {
  const candidate = state.applyTransaction(transaction);
  if (!candidate.transactions.includes(transaction) || candidate.state.doc.eq(state.doc))
    return null;
  return candidate.state;
}

export function createPromptAtomBackspace(state: EditorState): Transaction | null {
  const { selection } = state;
  const previous = selection.$from.nodeBefore?.type.name;
  if (
    !selection.empty ||
    (previous !== PROMPT_REFERENCE_NODE &&
      previous !== PROMPT_ASSET_NODE &&
      previous !== PROMPT_IMAGE_SLOT_NODE)
  )
    return null;
  return state.tr.delete(selection.from - 1, selection.from);
}

export interface PromptMentionRange {
  from: number;
  to: number;
}

/** User dismissal is a normal edit, so undo may restore @ and reopen the picker. */
export function createPromptMentionCancellation(
  state: EditorState,
  range: PromptMentionRange | null,
): Transaction | null {
  if (
    !range ||
    !Number.isInteger(range.from) ||
    !Number.isInteger(range.to) ||
    range.to <= range.from ||
    range.from < 0 ||
    range.to > state.doc.content.size ||
    !state.doc.textBetween(range.from, range.to).startsWith("@")
  )
    return null;
  return state.tr.delete(range.from, range.to);
}

/** All user text, including @, is persisted and uses the same capacity validation. */
export function promptTransactionWithinCapacity(
  transaction: Transaction,
  references: readonly NodeFlowReference[],
): boolean {
  if (!transaction.docChanged) return true;
  try {
    serializeNodeFlowPrompt(documentToPromptParts(transaction.doc.toJSON()), references);
    return true;
  } catch {
    return false;
  }
}
