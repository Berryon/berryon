import {
  type AgentComposerPin,
  type AgentComposerSegment,
  agentInspirationIntentSchema,
  isOfficialSkillId,
} from "@repo/shared";
import type { JSONContent } from "@tiptap/core";
import type { ComposerPinAttrs } from "@/stores/use-composer-pins";
import type { ComposerReferenceAttrs } from "./chat-composer-reference-node";
import type { ComposerSkillAttrs } from "./chat-composer-skill-node";

export interface SerializedComposerDocument {
  content: AgentComposerSegment[];
  text: string;
  references: ComposerReferenceAttrs[];
  /** Image pins in message order; sent as one ordered pins segment after the text. */
  pins: ComposerPinAttrs[];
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
      .filter((node) => node.type !== "composerSkill" || isOfficialSkillId(node.attrs?.skillId))
      .map(removeUnsupportedComposerSkills),
  };
}

export function serializeComposerDocument(doc: JSONContent): SerializedComposerDocument {
  const content: AgentComposerSegment[] = [];
  const references: ComposerReferenceAttrs[] = [];
  const pins: ComposerPinAttrs[] = [];
  const blocks = doc.content ?? [];
  const skillNode = findNode(doc, "composerSkill");
  const skill =
    skillNode && isOfficialSkillId(skillNode.attrs?.skillId)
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
    walkNode(block, content, references, pins);
  }
  const numberedPins = pins.map((pin, index) => ({ ...pin, number: index + 1 }));
  if (numberedPins.length > 0)
    content.push({ type: "pins", items: numberedPins.map(toComposerPinItem) });

  return {
    content: content.filter((segment) => {
      if (segment.type === "text") return segment.content.length > 0;
      if (segment.type === "references" || segment.type === "pins") return segment.items.length > 0;
      return Boolean(segment.skillId);
    }),
    text: content
      .map((segment) => {
        if (segment.type === "text") return segment.content;
        if (segment.type === "references")
          return segment.items.map((item) => `@${item.label}`).join("");
        if (segment.type === "pins") return "";
        return `@${skill?.title ?? segment.skillId}`;
      })
      .join(""),
    references,
    pins: numberedPins,
    editorJson: doc,
    ...(skill?.skillId ? { skill } : {}),
  };
}

export function toComposerPinItem(pin: ComposerPinAttrs): AgentComposerPin {
  const note = pin.note.trim();
  const objectLabel = pin.objectLabel?.trim().slice(0, 80);
  const label = pin.imageLabel.trim().slice(0, 120);
  return {
    id: pin.pinId,
    number: pin.number,
    image: {
      url: pin.imageUrl,
      ...(pin.shapeId ? { shapeId: pin.shapeId } : {}),
      ...(label ? { label } : {}),
    },
    x: pin.x,
    y: pin.y,
    ...(pin.area ? { area: pin.area } : {}),
    ...(objectLabel ? { objectLabel } : {}),
    ...(note ? { note } : {}),
  };
}

export function hasComposerPins(content: AgentComposerSegment[]) {
  return content.some((segment) => segment.type === "pins" && segment.items.length > 0);
}

/** Trim the whole message, preserving whitespace between text and inline references. */
export function trimComposerContent(content: AgentComposerSegment[]): AgentComposerSegment[] {
  const pins = content.filter((segment) => segment.type === "pins");
  const trimmed = content
    .filter((segment) => segment.type !== "pins")
    .map((segment) => ({ ...segment }));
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
  return [...trimmed, ...pins];
}

export function hasComposerContent(content: AgentComposerSegment[]): boolean {
  return content.some((segment) => {
    if (segment.type === "text") return segment.content.trim().length > 0;
    if (segment.type === "references") return segment.items.length > 0;
    // A pin alone is only a location; it needs its own instruction or message text.
    if (segment.type === "pins") return segment.items.some((item) => Boolean(item.note));
    return Boolean(segment.skillId);
  });
}

function walkNode(
  node: JSONContent,
  content: AgentComposerSegment[],
  references: ComposerReferenceAttrs[],
  pins: ComposerPinAttrs[],
) {
  if (node.type === "text") {
    const attrs = node.marks?.find((mark) => mark.type === "inspiration")?.attrs;
    if (node.text && typeof attrs?.original === "string") {
      const intent = agentInspirationIntentSchema.safeParse(attrs.intent);
      if (intent.success) {
        const original = Array.from(attrs.original as string);
        const current = Array.from(node.text);
        let start = 0,
          end = 0;
        while (start < current.length && current[start] === original[start]) start++;
        while (
          end < Math.min(current.length, original.length) - start &&
          current.at(-1 - end) === original.at(-1 - end)
        )
          end++;
        const addPart = (part: string) => {
          if (part) content.push({ type: "text", content: part, inspiration: intent.data });
        };
        if (start + end >= 4 || start + end === current.length) {
          addPart(current.slice(0, start).join(""));
          appendText(content, current.slice(start, current.length - end).join(""));
          addPart(current.slice(current.length - end).join(""));
          return;
        }
      }
    }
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
  if (node.type === "composerPin") {
    const pin = normalizePinAttrs(node.attrs);
    if (pin) pins.push(pin);
    return;
  }
  if (node.type === "composerSkill") {
    const skillId = stringAttr(node.attrs?.skillId);
    if (isOfficialSkillId(skillId)) {
      if (!content.some((segment) => segment.type === "skill")) {
        content.push({ type: "skill", skillId });
      }
    }
    return;
  }
  for (const child of node.content ?? []) walkNode(child, content, references, pins);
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
  if (last?.type === "text" && !last.inspiration) {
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

function unitAttr(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1
    ? value
    : null;
}

function normalizePinArea(value: unknown): ComposerPinAttrs["area"] {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  const x1 = unitAttr(record.x1);
  const y1 = unitAttr(record.y1);
  const x2 = unitAttr(record.x2);
  const y2 = unitAttr(record.y2);
  if (x1 === null || y1 === null || x2 === null || y2 === null) return undefined;
  return { x1, y1, x2, y2 };
}

function normalizePinAttrs(attrs: Record<string, unknown> | undefined): ComposerPinAttrs | null {
  const x = unitAttr(attrs?.x);
  const y = unitAttr(attrs?.y);
  const pinId = stringAttr(attrs?.pinId);
  const imageUrl = stringAttr(attrs?.imageUrl);
  if (x === null || y === null || !pinId || !imageUrl) return null;
  const area = normalizePinArea(attrs?.area);
  const objectLabel = stringAttr(attrs?.objectLabel).trim().slice(0, 80);
  return {
    pinId,
    number: typeof attrs?.number === "number" ? attrs.number : 0,
    imageUrl,
    shapeId: stringAttr(attrs?.shapeId),
    imageLabel: stringAttr(attrs?.imageLabel),
    x,
    y,
    ...(area ? { area } : {}),
    ...(objectLabel ? { objectLabel } : {}),
    note: stringAttr(attrs?.note).slice(0, 500),
  };
}

function stringAttr(value: unknown) {
  return typeof value === "string" ? value : "";
}
