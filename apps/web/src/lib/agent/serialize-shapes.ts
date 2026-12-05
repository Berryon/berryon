import {
  type AgentContext,
  type AgentContextShape,
  agentContextSchema,
  MAX_AGENT_CONTEXT_PROP_STRING_VALUE,
  mediaReferenceSchema,
} from "@repo/shared";
import type { Editor } from "tldraw";
import { requestCanvasSaveAndWait } from "@/lib/canvas-events";

const STORYBOARD_ROWS_MAX_COUNT = 12;
const canvasSnapshotSequences = new WeakMap<Editor, number>();
// ponytail: keep one request bounded; use server-backed content handles if 64k notes become real.

export type SimpleShape = AgentContextShape;
export type CanvasContext = AgentContext;

/**
 * Serialize all shapes on canvas for agent consumption
 * Rounds coordinates to integers to reduce token usage
 */
export function serializeShapesForAgent(editor: Editor): SimpleShape[] {
  return serializeShapes(editor, []);
}

function serializeShapes(editor: Editor, selectedShapeIds: string[]): SimpleShape[] {
  const selectedSet = new Set(selectedShapeIds.map(String));
  const shapes = editor.getCurrentPageShapes();
  return shapes.map((shape) => {
    const bounds = editor.getShapeGeometry(shape).bounds;
    const isSelected = selectedSet.has(String(shape.id));
    const result: SimpleShape = {
      id: shape.id,
      type: shape.type,
      x: Math.round(shape.x),
      y: Math.round(shape.y),
      w: Math.round(bounds.w),
      h: Math.round(bounds.h),
    };

    // Include relevant props based on shape type
    const props = extractRelevantProps(editor, shape, isSelected);
    if (props && Object.keys(props).length > 0) {
      result.props = props;
    }

    return result;
  });
}

/**
 * Build complete canvas context for agent
 */
export function buildCanvasContext(editor: Editor): CanvasContext {
  const viewportBounds = editor.getViewportPageBounds();
  const selectedShapeIds = editor.getSelectedShapeIds().map(String);
  const snapshotSequence = (canvasSnapshotSequences.get(editor) ?? 0) + 1;
  const context = agentContextSchema.parse({
    snapshotSequence,
    shapes: serializeShapes(editor, selectedShapeIds),
    selectedShapeIds,
    viewportBounds: {
      x: Math.round(viewportBounds.x),
      y: Math.round(viewportBounds.y),
      w: Math.round(viewportBounds.w),
      h: Math.round(viewportBounds.h),
    },
  });
  canvasSnapshotSequences.set(editor, snapshotSequence);
  return context;
}

export async function buildCanvasContextWithSavedImages(editor: Editor): Promise<CanvasContext> {
  const context = buildCanvasContext(editor);
  if (
    !context.shapes.some(
      (shape) => shape.type === "image" && typeof shape.props?.assetUrl === "string",
    )
  ) {
    return context;
  }
  await requestCanvasSaveAndWait(undefined, true);
  return buildCanvasContext(editor);
}

function extractRelevantProps(
  editor: Editor,
  shape: { type: string; props: unknown; meta?: unknown },
  isSelected: boolean,
): Record<string, unknown> | null {
  const props = shape.props as Record<string, unknown>;
  switch (shape.type) {
    case "image":
      return isSelected
        ? extractSelectedMediaProps(editor, props, shape.meta, "image")
        : extractMediaSummary(editor, props, shape.meta, "image");
    case "video":
      return isSelected
        ? extractSelectedMediaProps(editor, props, shape.meta, "video")
        : extractMediaSummary(editor, props, shape.meta, "video");
    case "text": {
      const text = typeof props.text === "string" ? props.text : "";
      return text
        ? {
            text: text.slice(0, MAX_AGENT_CONTEXT_PROP_STRING_VALUE),
            contentLength: text.length,
          }
        : null;
    }
    case "script": {
      const content = typeof props.content === "string" ? props.content : "";
      const result: Record<string, unknown> = {
        title: props.title || "",
        content: content.slice(0, MAX_AGENT_CONTEXT_PROP_STRING_VALUE),
        contentLength: content.length,
      };
      addValue(result, "primaryArtifact", pickString(props.primaryArtifact));
      addValue(result, "committedIdentity", pickString(props.committedIdentity));
      addValue(
        result,
        "committedConstraints",
        pickCommittedConstraints(props.committedConstraints),
      );
      return result;
    }
    case "storyboard":
    case "storyboard-table":
      return isSelected ? extractStoryboardProps(props) : null;
    default:
      return null;
  }
}

function extractMediaSummary(
  editor: Editor,
  props: Record<string, unknown>,
  metaInput: unknown,
  mediaType: "image" | "video",
): Record<string, unknown> | null {
  const meta = toRecord(metaInput);
  const generation = toRecord(meta.generation);
  const assetId = pickString(props.assetId);
  const assetProps = assetId ? getAssetProps(editor, assetId) : {};
  const assetUrl =
    mediaType === "video"
      ? pickMediaUrl(meta.videoUrl, assetProps.src, props.url, props.assetUrl)
      : pickMediaUrl(assetProps.src, props.url, props.assetUrl);
  const out: Record<string, unknown> = {};
  addValue(out, "assetUrl", assetUrl);

  if (meta.source !== "ai-generated" && !toRecordOrUndefined(meta.generation)) {
    return Object.keys(out).length > 0 ? out : null;
  }

  addValue(out, "name", pickString(meta.name, assetProps.name));
  addValue(out, "source", pickString(meta.source));
  addValue(out, "mediaType", pickString(meta.mediaType) ?? mediaType);
  addValue(out, "aspectRatio", pickString(meta.aspectRatio));
  addValue(out, "imageSize", pickString(meta.imageSize));
  addValue(out, "quality", pickString(meta.quality));
  addValue(out, "duration", pickNumber(meta.duration));
  addValue(out, "resolution", pickString(meta.resolution));
  addValue(out, "sourceVideoUrl", pickMediaUrl(meta.sourceVideoUrl));
  addValue(out, "originalWidth", pickNumber(meta.originalWidth, assetProps.w));
  addValue(out, "originalHeight", pickNumber(meta.originalHeight, assetProps.h));
  addValue(out, "requestedWidth", pickNumber(meta.requestedWidth));
  addValue(out, "requestedHeight", pickNumber(meta.requestedHeight));
  addValue(out, "generatedAt", pickNumber(meta.generatedAt));
  addValue(out, "outputIndex", pickNumber(generation.outputIndex));
  addValue(out, "generationTaskId", pickString(generation.taskId, meta.taskId));
  addValue(out, "artifactIntent", pickString(meta.artifactIntent));
  const supersedesShapeIds = pickStringArray(meta.supersedesShapeIds);
  if (supersedesShapeIds.length > 0) out.supersedesShapeIds = supersedesShapeIds;

  return Object.keys(out).length > 0 ? out : null;
}

function extractSelectedMediaProps(
  editor: Editor,
  props: Record<string, unknown>,
  metaInput: unknown,
  mediaType: "image" | "video",
): Record<string, unknown> | null {
  const meta = toRecord(metaInput);
  const generation = toRecord(meta.generation);
  const assetId = pickString(props.assetId);
  const assetProps = assetId ? getAssetProps(editor, assetId) : {};
  const out: Record<string, unknown> = {};
  addValue(out, "assetId", assetId);
  const assetUrl =
    mediaType === "video"
      ? pickMediaUrl(meta.videoUrl, assetProps.src, props.url, props.assetUrl)
      : pickMediaUrl(assetProps.src, props.url, props.assetUrl);
  addValue(out, "assetUrl", assetUrl);
  addValue(out, "name", pickString(meta.name, assetProps.name));
  addValue(out, "mimeType", pickString(assetProps.mimeType));
  addValue(out, "source", pickString(meta.source));
  addValue(out, "mediaType", pickString(meta.mediaType) ?? mediaType);
  addValue(out, "aspectRatio", pickString(meta.aspectRatio));
  addValue(out, "imageSize", pickString(meta.imageSize));
  addValue(out, "quality", pickString(meta.quality));
  addValue(out, "duration", pickNumber(meta.duration));
  addValue(out, "resolution", pickString(meta.resolution));
  addValue(out, "sourceVideoUrl", pickMediaUrl(meta.sourceVideoUrl));
  addValue(out, "originalWidth", pickNumber(meta.originalWidth, assetProps.w));
  addValue(out, "originalHeight", pickNumber(meta.originalHeight, assetProps.h));
  addValue(out, "requestedWidth", pickNumber(meta.requestedWidth));
  addValue(out, "requestedHeight", pickNumber(meta.requestedHeight));
  addValue(out, "outputIndex", pickNumber(generation.outputIndex));
  addValue(out, "generationTaskId", pickString(generation.taskId, meta.taskId));
  addValue(out, "artifactIntent", pickString(meta.artifactIntent));
  const supersedesShapeIds = pickStringArray(meta.supersedesShapeIds);
  if (supersedesShapeIds.length > 0) out.supersedesShapeIds = supersedesShapeIds;
  return Object.keys(out).length > 0 ? out : null;
}

function extractStoryboardProps(props: Record<string, unknown>): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  addStringProp(out, props, "title");
  const rows = Array.isArray(props.rows) ? props.rows.map(toStoryboardRow).filter(Boolean) : [];
  out.rowCount = rows.length;
  if (rows.length > 0) out.rows = rows.slice(0, STORYBOARD_ROWS_MAX_COUNT);
  const characters = Array.isArray(props.characters)
    ? props.characters.map(toStoryboardCharacter).filter(Boolean)
    : [];
  if (characters.length > 0) out.characters = characters;
  const refImageIds = Array.isArray(props.refImageIds)
    ? props.refImageIds.filter((id) => typeof id === "string")
    : [];
  if (refImageIds.length > 0) out.refImageIds = refImageIds;
  return Object.keys(out).length > 0 ? out : null;
}

function toStoryboardRow(value: unknown): Record<string, unknown> | null {
  const row = toRecordOrUndefined(value);
  if (!row) return null;
  return pickRecordStrings(row, [
    "id",
    "name",
    "timeRange",
    "shotType",
    "cameraWork",
    "soundEffect",
    "dialogue",
    "scene",
  ]);
}

function toStoryboardCharacter(value: unknown): Record<string, unknown> | null {
  const character = toRecordOrUndefined(value);
  if (!character) return null;
  const result = pickRecordStrings(character, ["shapeId", "name"]);
  addValue(result, "thumbnailUrl", pickMediaUrl(character.thumbnailUrl));
  const referenceUrls = Array.isArray(character.referenceUrls)
    ? character.referenceUrls.filter((url) => mediaReferenceSchema.safeParse(url).success)
    : [];
  if (referenceUrls.length > 0) result.referenceUrls = referenceUrls;
  return Object.keys(result).length > 0 ? result : null;
}

function pickRecordStrings(
  record: Record<string, unknown>,
  keys: string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) addValue(out, key, pickString(record[key]));
  return out;
}

function addStringProp(
  out: Record<string, unknown>,
  props: Record<string, unknown>,
  key: string,
  maxLength?: number,
) {
  const value = props[key];
  if (typeof value !== "string" || value.length === 0) return;
  out[key] = maxLength && value.length > maxLength ? `${value.slice(0, maxLength)}…` : value;
}

function getAssetProps(editor: Editor, assetId: string): Record<string, unknown> {
  const asset = editor.getAsset(assetId as Parameters<Editor["getAsset"]>[0]) as
    | { props?: Record<string, unknown> }
    | null
    | undefined;
  return asset?.props ?? {};
}

function pickString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.length > 0);
}

function pickStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.length > 0)
    : [];
}

function pickCommittedConstraints(value: unknown) {
  const record = toRecord(value);
  const preserve = pickStringArray(record.preserve);
  const avoid = pickStringArray(record.avoid);
  return preserve.length > 0 || avoid.length > 0 ? { preserve, avoid } : undefined;
}

function pickNumber(...values: unknown[]): number | undefined {
  return values.find(
    (value): value is number => typeof value === "number" && Number.isFinite(value),
  );
}

function addValue(out: Record<string, unknown>, key: string, value: unknown) {
  if (value !== undefined && value !== null) out[key] = value;
}

function toRecord(value: unknown): Record<string, unknown> {
  return toRecordOrUndefined(value) ?? {};
}

function toRecordOrUndefined(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

function pickMediaUrl(...values: unknown[]): string | undefined {
  return values.find((value): value is string => mediaReferenceSchema.safeParse(value).success);
}
