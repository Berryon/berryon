import { type AgentComposerSegment, isAgentProductSkillId } from "@repo/shared";
import type { JSONContent } from "@tiptap/core";
import type { ComposerReferenceAttrs } from "./chat-composer-reference-node";
import type { ComposerSkillAttrs } from "./chat-composer-skill-node";

export interface SerializedComposerDocument {
  content: AgentComposerSegment[];
  text: string;
  references: ComposerReferenceAttrs[];
  editorJson: JSONContent;
  skill?: ComposerSkillAttrs;
}

export function buildComposerReferenceContent(attrs: ComposerReferenceAttrs[]): JSONContent[] {
  return attrs.flatMap((item) => [
    { type: "composerReference", attrs: item },
    { type: "text", text: " " },
  ]);
}

export function removeUnsupportedComposerSkills(doc: JSONContent): JSONContent {
  if (!doc.content) return doc;
  return {
    ...doc,
    content: doc.content
      .filter((node) => node.type !== "composerSkill" || isAgentProductSkillId(node.attrs?.skillId))
      .map(removeUnsupportedComposerSkills),
  };
}

export function serializeComposerDocument(doc: JSONContent): SerializedComposerDocument {
  const content: AgentComposerSegment[] = [];
  const references: ComposerReferenceAttrs[] = [];
  const blocks = doc.content ?? [];
  const skillNode = findNode(doc, "composerSkill");
  const skill = skillNode
    ? {
        skillId: stringAttr(skillNode.attrs?.skillId),
        title: stringAttr(skillNode.attrs?.title) || stringAttr(skillNode.attrs?.skillId),
        ...(stringAttr(skillNode.attrs?.version)
          ? { version: stringAttr(skillNode.attrs?.version) }
          : {}),
      }
    : undefined;

  for (const [index, block] of blocks.entries()) {
    if (index > 0) appendText(content, "\n");
    walkNode(block, content, references);
  }

  return {
    content: content.filter((segment) => {
      if (segment.type === "text") return segment.content.length > 0;
      if (segment.type === "references") return segment.items.length > 0;
      return Boolean(segment.skillId);
    }),
    text: content
      .map((segment) => {
        if (segment.type === "text") return segment.content;
        if (segment.type === "references")
          return segment.items.map((item) => `@${item.label}`).join("");
        return `@${skill?.title ?? segment.skillId}`;
      })
      .join(""),
    references,
    editorJson: doc,
    ...(skill?.skillId ? { skill } : {}),
  };
}

/** Trim the whole message, preserving whitespace between text and inline references. */
export function trimComposerContent(content: AgentComposerSegment[]): AgentComposerSegment[] {
  const trimmed = content.map((segment) => ({ ...segment }));
  while (trimmed[0]?.type === "text") {
    trimmed[0].content = trimmed[0].content.trimStart();
    if (trimmed[0].content) break;
    trimmed.shift();
  }
  while (trimmed.at(-1)?.type === "text") {
    const last = trimmed.at(-1);
    if (last?.type !== "text") break;
    last.content = last.content.trimEnd();
    if (last.content) break;
    trimmed.pop();
  }
  return trimmed;
}

export function hasComposerContent(content: AgentComposerSegment[]): boolean {
  return content.some((segment) => {
    if (segment.type === "text") return segment.content.trim().length > 0;
    if (segment.type === "references") return segment.items.length > 0;
    return Boolean(segment.skillId);
  });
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
  if (node.type === "composerSkill") {
    const skillId = stringAttr(node.attrs?.skillId);
    if (skillId) {
      if (!content.some((segment) => segment.type === "skill")) {
        content.push({ type: "skill", skillId });
      }
    }
    return;
  }
  for (const child of node.content ?? []) walkNode(child, content, references);
}

function findNode(node: JSONContent, type: string): JSONContent | undefined {
  if (node.type === type) return node;
  for (const child of node.content ?? []) {
    const found = findNode(child, type);
    if (found) return found;
  }
  return undefined;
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
