import type { AgentComposerSegment } from "@repo/shared";
import type { JSONContent } from "@tiptap/core";
import type { ComposerReferenceAttrs } from "./chat-composer-reference-node";

export interface SerializedComposerDocument {
  content: AgentComposerSegment[];
  text: string;
  references: ComposerReferenceAttrs[];
  editorJson: JSONContent;
}

export function buildComposerReferenceContent(attrs: ComposerReferenceAttrs[]): JSONContent[] {
  return attrs.flatMap((item) => [
    { type: "composerReference", attrs: item },
    { type: "text", text: " " },
  ]);
}

export function serializeComposerDocument(doc: JSONContent): SerializedComposerDocument {
  const content: AgentComposerSegment[] = [];
  const references: ComposerReferenceAttrs[] = [];
  const blocks = doc.content ?? [];

  for (const [index, block] of blocks.entries()) {
    if (index > 0) appendText(content, "\n");
    walkNode(block, content, references);
  }

  return {
    content: content.filter((segment) =>
      segment.type === "text" ? segment.content.length > 0 : segment.items.length > 0,
    ),
    text: content
      .map((segment) =>
        segment.type === "text"
          ? segment.content
          : segment.items.map((item) => `@${item.label}`).join(""),
      )
      .join(""),
    references,
    editorJson: doc,
  };
}

export function hasComposerContent(content: AgentComposerSegment[]): boolean {
  return content.some((segment) =>
    segment.type === "text" ? segment.content.trim().length > 0 : segment.items.length > 0,
  );
}

function walkNode(
  node: JSONContent,
  content: AgentComposerSegment[],
  references: ComposerReferenceAttrs[],
) {
  if (node.type === "text") {
    appendText(content, node.text ?? "");
    return;
  }
  if (node.type === "hardBreak") {
    appendText(content, "\n");
    return;
  }
  if (node.type === "composerReference") {
    const attrs = normalizeReferenceAttrs(node.attrs);
    references.push(attrs);
    appendReference(content, attrs);
    return;
  }
  for (const child of node.content ?? []) walkNode(child, content, references);
}

function appendText(content: AgentComposerSegment[], text: string) {
  if (!text) return;
  const last = content.at(-1);
  if (last?.type === "text") {
    last.content += text;
    return;
  }
  content.push({ type: "text", content: text });
}

function appendReference(content: AgentComposerSegment[], attrs: ComposerReferenceAttrs) {
  const item = {
    id: attrs.id,
    url: attrs.uploadedUrl || attrs.url,
    label: attrs.label,
  };
  const last = content.at(-1);
  if (last?.type === "references") {
    last.items.push(item);
    return;
  }
  content.push({ type: "references", items: [item] });
}

function normalizeReferenceAttrs(
  attrs: Record<string, unknown> | undefined,
): ComposerReferenceAttrs {
  return {
    id: stringAttr(attrs?.id),
    url: stringAttr(attrs?.url),
    uploadedUrl: stringAttr(attrs?.uploadedUrl),
    label: stringAttr(attrs?.label) || "Reference",
    pending: attrs?.pending === true,
    uploadState:
      attrs?.uploadState === "uploading" || attrs?.uploadState === "failed"
        ? attrs.uploadState
        : "ready",
  };
}

function stringAttr(value: unknown) {
  return typeof value === "string" ? value : "";
}
