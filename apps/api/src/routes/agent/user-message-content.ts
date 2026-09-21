import type { AgentComposerSegment, AgentContextInput, AgentMessageSegment } from "@repo/shared";
import { getProductSkillDefinition, getProductSkillMetadata } from "./skill-registry";

interface NormalizeUserMessageInput {
  message?: string;
  content?: AgentComposerSegment[];
  referenceImages?: string[];
  canvasContext: AgentContextInput;
}

export interface NormalizedUserMessage {
  message: string;
  referenceImages: string[];
  persistedContent: AgentMessageSegment[];
}

export function normalizeUserMessage(input: NormalizeUserMessageInput): NormalizedUserMessage {
  if (input.content) return normalizeComposerContent(input.content, input.canvasContext);
  return normalizeLegacyContent(input);
}

function normalizeComposerContent(
  content: AgentComposerSegment[],
  canvasContext: AgentContextInput,
): NormalizedUserMessage {
  const persistedContent: AgentMessageSegment[] = [];
  const referenceImages: string[] = [];
  const messageParts: string[] = [];

  for (const segment of content) {
    if (segment.type === "text") {
      if (!segment.content) continue;
      persistedContent.push(segment);
      messageParts.push(segment.content);
      continue;
    }

    if (segment.type === "skill") {
      const skill = getProductSkillDefinition(segment.skillId);
      messageParts.push(`@${skill?.title ?? segment.skillId}`);
      if (skill)
        persistedContent.push({ type: "skill", skill: getProductSkillMetadata([skill])[0]! });
      continue;
    }

    const items = segment.items.map((item) => {
      const label = item.label.trim() || `Reference ${referenceImages.length + 1}`;
      referenceImages.push(item.url);
      messageParts.push(`@${label}`);
      return {
        id: `composer:${item.id}`,
        source: "attached" as const,
        mediaType: "image" as const,
        url: item.url,
        label,
      };
    });
    persistedContent.push({ type: "references", items });
  }

  if (referenceImages.length === 0) {
    const selectedImages = buildLegacyReferenceItems(undefined, canvasContext).filter(
      (item) => item.source === "selected_shape" && item.mediaType === "image" && item.url,
    );
    if (selectedImages.length > 0) {
      persistedContent.push({ type: "references", items: selectedImages });
      referenceImages.push(...selectedImages.map((item) => item.url!));
    }
  }

  return {
    message: messageParts.join("").trim(),
    referenceImages,
    persistedContent,
  };
}

function normalizeLegacyContent(input: NormalizeUserMessageInput): NormalizedUserMessage {
  const message = input.message?.trim() ?? "";
  const content: AgentMessageSegment[] = [{ type: "text", content: message }];
  const referenceItems = buildLegacyReferenceItems(input.referenceImages, input.canvasContext);
  if (referenceItems.length > 0) content.push({ type: "references", items: referenceItems });

  return {
    message,
    referenceImages: input.referenceImages ?? [],
    persistedContent: content,
  };
}

function buildLegacyReferenceItems(
  referenceImages: string[] | undefined,
  canvasContext: AgentContextInput,
) {
  const items: Array<{
    id: string;
    source: "attached" | "selected_shape";
    mediaType: "image" | "video";
    url?: string;
    label: string;
    shapeId?: string;
  }> = [];
  const seenUrls = new Set<string>();
  const seenIds = new Set<string>();

  for (const [index, url] of (referenceImages ?? []).entries()) {
    if (seenUrls.has(url)) continue;
    const id = `attached:${index + 1}`;
    items.push({
      id,
      source: "attached",
      mediaType: "image",
      url,
      label: `Reference ${index + 1}`,
    });
    seenUrls.add(url);
    seenIds.add(id);
  }

  const selectedSet = new Set(canvasContext.selectedShapeIds);
  for (const shape of canvasContext.shapes) {
    if (!selectedSet.has(shape.id)) continue;
    if (shape.type !== "image" && shape.type !== "video") continue;

    const props = toRecord(shape.props);
    const url = pickString(props.assetUrl, props.videoUrl, props.sourceVideoUrl);
    if (url && seenUrls.has(url)) continue;
    if (seenIds.has(shape.id)) continue;

    const mediaType = props.mediaType === "video" || shape.type === "video" ? "video" : "image";
    items.push({
      id: shape.id,
      source: "selected_shape",
      mediaType,
      shapeId: shape.id,
      ...(url ? { url } : {}),
      label: shape.type,
    });
    if (url) seenUrls.add(url);
    seenIds.add(shape.id);
  }

  return items.slice(0, 16);
}

function toRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function pickString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.length > 0);
}
