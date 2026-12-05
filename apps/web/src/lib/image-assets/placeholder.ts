import type { MidjourneyOptions } from "@repo/shared";
import { AssetRecordType, createShapeId, type Editor, type TLShapeId } from "tldraw";
import { i18n } from "@/i18n";
import { normalizeAspectRatio } from "../aspect-ratio";
import { generateNameFromPrompt } from "../card-name-utils";
import {
  getPlaceholderDimensions,
  getVideoPlaceholderDimensions,
  PLACEHOLDER_IMAGE,
} from "../image-assets-helpers";
import { safeCreateAssets, safeCreateShape, safeDeleteShape } from "../safe-tldraw";
import { type ImageMeta, sanitizeMeta } from "./sanitize";

// Options for creating placeholder shape
export interface PlaceholderOptions {
  taskId: string;
  outputIndex?: number;
  shapeId?: TLShapeId;
  parentId?: TLShapeId;
  aspectRatio: string;
  modelId: string;
  modelName: string;
  prompt: string;
  artifactIntent?: string;
  supersedesShapeIds?: string[];
  imageSize: string;
  quality?: string;
  requestedWidth?: number;
  requestedHeight?: number;
  midjourneyOptions?: MidjourneyOptions;
  mediaType?: "image" | "video";
  source?: "draft" | "generating";
  name?: string;
  duration?: number;
  resolution?: string;
  sourceVideoUrl?: string;
  position?: { x: number; y: number; anchorLeft?: boolean };
  /** Visual frame. Stored aspect ratio stays the request value. */
  displaySize?: { width: number; height: number };
}

// Create a placeholder shape for generating image
export const createPlaceholderShape = (editor: Editor, options: PlaceholderOptions): string => {
  const {
    taskId,
    aspectRatio,
    modelId,
    modelName,
    prompt,
    artifactIntent,
    supersedesShapeIds,
    imageSize,
    quality,
    requestedWidth,
    requestedHeight,
    midjourneyOptions,
    mediaType = "image",
    source = "generating",
    name,
    duration,
    resolution,
    sourceVideoUrl,
    position,
    displaySize,
  } = options;
  const normalizedAspectRatio = normalizeAspectRatio(aspectRatio);

  // Calculate dimensions based on aspect ratio
  const { width, height } = displaySize
    ? displaySize
    : mediaType === "video"
      ? getVideoPlaceholderDimensions(aspectRatio)
      : getPlaceholderDimensions(aspectRatio);

  // Get position in page coordinates: custom or center of viewport
  const { x, y } = position ?? editor.screenToPage(editor.getViewportScreenCenter());
  const anchorLeft = position?.anchorLeft ?? false;
  const finalX = anchorLeft ? x : x - width / 2;
  const finalY = y - height / 2;

  // Create asset for placeholder
  const assetId = AssetRecordType.createId();
  if (
    !safeCreateAssets(
      editor,
      [
        {
          id: assetId,
          type: "image",
          typeName: "asset",
          props: {
            name: "placeholder",
            src: PLACEHOLDER_IMAGE,
            w: 1,
            h: 1,
            mimeType: "image/png",
            isAnimated: false,
          },
          meta: {},
        },
      ],
      false,
    )
  )
    throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));

  // Create placeholder shape
  const shapeId = options.shapeId ?? createShapeId();
  const generation =
    source === "generating"
      ? {
          version: 1 as const,
          taskId,
          outputIndex: options.outputIndex ?? 0,
          status: "pending" as const,
          mediaType,
        }
      : undefined;

  if (
    !safeCreateShape(
      editor,
      {
        id: shapeId,
        parentId: options.parentId,
        type: "image",
        x: finalX,
        y: finalY,
        props: {
          assetId,
          w: width,
          h: height,
        },
        meta: sanitizeMeta({
          source,
          name:
            name ??
            generateNameFromPrompt(
              prompt,
              mediaType === "video"
                ? i18n.t("canvas:actionBar.videoCardName")
                : i18n.t("canvas:actionBar.imageCardName"),
            ),
          mediaType,
          taskId,
          modelId,
          modelName,
          prompt,
          artifactIntent,
          supersedesShapeIds,
          aspectRatio: normalizedAspectRatio,
          imageSize,
          quality,
          requestedWidth,
          requestedHeight,
          midjourneyOptions,
          duration,
          resolution,
          sourceVideoUrl,
          createdAt: Date.now(),
          generation,
        }) as ImageMeta,
      },
      false,
    )
  )
    throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));

  return shapeId;
};

// Create a placeholder for inpainting, using the original shape's exact dimensions
export const createInpaintPlaceholder = (
  editor: Editor,
  options: {
    prompt: string;
    width: number;
    height: number;
    x: number;
    y: number;
  },
): string => {
  const { prompt, width, height, x, y } = options;

  const assetId = AssetRecordType.createId();
  if (
    !safeCreateAssets(
      editor,
      [
        {
          id: assetId,
          type: "image",
          typeName: "asset",
          props: {
            name: "placeholder",
            src: PLACEHOLDER_IMAGE,
            w: 1,
            h: 1,
            mimeType: "image/png",
            isAnimated: false,
          },
          meta: {},
        },
      ],
      false,
    )
  )
    throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));

  const shapeId = createShapeId();
  if (
    !safeCreateShape(
      editor,
      {
        id: shapeId,
        type: "image",
        x,
        y,
        props: { assetId, w: width, h: height },
        meta: sanitizeMeta({
          source: "generating",
          name: i18n.t("canvas:defaults.inpaint"),
          modelId: "inpaint",
          modelName: i18n.t("canvas:defaults.inpaint"),
          prompt,
        }) as ImageMeta,
      },
      false,
    )
  )
    throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));

  return shapeId;
};

// Remove placeholder shape (on error)
export const removePlaceholderShape = (editor: Editor, shapeId: string): void => {
  safeDeleteShape(editor, shapeId as TLShapeId);
};
