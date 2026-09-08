import { AssetRecordType, createShapeId, type Editor, type TLShapeId } from "tldraw";
import { i18n } from "@/i18n";
import { normalizeAspectRatio } from "../aspect-ratio";
import { writeGenerationBinding } from "../generation-binding";
import { DEFAULT_MAX_IMAGE_SIZE, getImageDimensions } from "../image-assets-helpers";
import { resizePlaceholderShape } from "../placeholder-shape";
import {
  safeCreateAssets,
  safeCreateShape,
  safeDeleteShape,
  safeUpdateShape,
} from "../safe-tldraw";
import { type ImageMeta, sanitizeMeta } from "./sanitize";
import { buildSupersededShapeUpdates } from "./superseded-shapes";

// Update placeholder shape with real image (from URL)
export const updatePlaceholderWithImage = async (
  editor: Editor,
  shapeId: string,
  imageUrl: string,
  imageId?: string,
  metaOverride?: Partial<ImageMeta>,
): Promise<void> => {
  const shape = editor.getShape(shapeId as TLShapeId);
  if (!shape || shape.type !== "image") return;

  // Get image dimensions
  const dimensions = await getImageDimensions(imageUrl);

  // Create new asset with real image
  const newAssetId = AssetRecordType.createId();
  if (
    !safeCreateAssets(
      editor,
      [
        {
          id: newAssetId,
          type: "image",
          typeName: "asset",
          props: {
            name: "generated-image.png",
            src: imageUrl,
            w: dimensions.width,
            h: dimensions.height,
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

  // Get current meta and update it
  const currentMeta = shape.meta as ImageMeta;
  if (currentMeta.aspectRatio) {
    resizePlaceholderShape(editor, shapeId, {
      aspectRatio: currentMeta.aspectRatio,
      mediaType: currentMeta.mediaType ?? "image",
    });
  }

  const resizedShape = editor.getShape(shapeId as TLShapeId);
  if (!resizedShape || resizedShape.type !== "image") return;

  const newMeta = sanitizeMeta({
    source: "ai-generated",
    name: currentMeta.name,
    mediaType: currentMeta.mediaType ?? "image",
    modelId: currentMeta.modelId,
    modelName: currentMeta.modelName,
    prompt: currentMeta.prompt,
    artifactIntent: currentMeta.artifactIntent,
    supersedesShapeIds: currentMeta.supersedesShapeIds,
    supersededByShapeId: currentMeta.supersededByShapeId,
    aspectRatio: currentMeta.aspectRatio
      ? normalizeAspectRatio(currentMeta.aspectRatio)
      : currentMeta.aspectRatio,
    imageSize: currentMeta.imageSize,
    // Preserve generation-time choices so re-opening the shape restores
    // them in the action bar (quality for gpt-image-1.5, W/H for gpt-image-2).
    quality: currentMeta.quality,
    requestedWidth: currentMeta.requestedWidth,
    requestedHeight: currentMeta.requestedHeight,
    generatedAt: Date.now(),
    ...metaOverride,
    imageId: metaOverride?.imageId ?? imageId,
    originalWidth: metaOverride?.originalWidth ?? dimensions.width,
    originalHeight: metaOverride?.originalHeight ?? dimensions.height,
  });

  const currentBinding =
    currentMeta.generation?.status === "pending" ? currentMeta.generation : undefined;
  const resolvedMeta =
    currentBinding && !metaOverride?.generation
      ? writeGenerationBinding(newMeta, {
          ...currentBinding,
          status: "succeeded",
          mediaId: imageId,
        })
      : newMeta;

  // Update shape with new asset and meta
  const updated = safeUpdateShape(
    editor,
    {
      id: shapeId as TLShapeId,
      type: "image",
      props: {
        assetId: newAssetId,
      },
      meta: resolvedMeta,
    },
    false,
  );
  if (!updated) throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));
  if (updated) {
    for (const update of buildSupersededShapeUpdates(
      editor,
      currentMeta.supersedesShapeIds,
      shapeId,
    )) {
      safeUpdateShape(editor, update);
    }
  }
};

// Update placeholder shape with video result.
// Replaces the image placeholder with a proper video shape for inline playback.
export const updatePlaceholderWithVideo = (
  editor: Editor,
  shapeId: string,
  videoUrl: string,
  videoId: string,
  metaOverride?: Partial<ImageMeta>,
): void => {
  const shape = editor.getShape(shapeId as TLShapeId);
  if (!shape || shape.type !== "image") return;

  const currentMeta = shape.meta as ImageMeta;
  const w = (shape.props as { w: number }).w || DEFAULT_MAX_IMAGE_SIZE;
  const h = (shape.props as { h: number }).h || DEFAULT_MAX_IMAGE_SIZE;
  const { x, y } = shape;

  // Create video asset
  const newAssetId = AssetRecordType.createId();
  if (
    !safeCreateAssets(
      editor,
      [
        {
          id: newAssetId,
          type: "video",
          typeName: "asset",
          props: {
            name: "generated-video.mp4",
            src: videoUrl,
            w,
            h,
            mimeType: "video/mp4",
            isAnimated: true,
          },
          meta: {},
        },
      ],
      false,
    )
  )
    throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));

  const newMeta = sanitizeMeta({
    source: "ai-generated",
    name: currentMeta.name || i18n.t("canvas:actionBar.videoCardName"),
    mediaType: "video",
    modelId: currentMeta.modelId,
    modelName: currentMeta.modelName,
    prompt: currentMeta.prompt,
    aspectRatio: currentMeta.aspectRatio
      ? normalizeAspectRatio(currentMeta.aspectRatio)
      : currentMeta.aspectRatio,
    generatedAt: Date.now(),
    duration: currentMeta.duration,
    resolution: currentMeta.resolution,
    sourceVideoUrl: currentMeta.sourceVideoUrl,
    ...metaOverride,
    imageId: metaOverride?.imageId ?? videoId,
    videoUrl: metaOverride?.videoUrl ?? videoUrl,
    originalWidth: metaOverride?.originalWidth ?? currentMeta.originalWidth ?? w,
    originalHeight: metaOverride?.originalHeight ?? currentMeta.originalHeight ?? h,
  });
  const currentBinding =
    currentMeta.generation?.status === "pending" ? currentMeta.generation : undefined;
  const resolvedMeta =
    currentBinding && !metaOverride?.generation
      ? writeGenerationBinding(newMeta, {
          ...currentBinding,
          status: "succeeded",
          mediaId: videoId,
        })
      : newMeta;

  // Replace placeholder image shape with video shape
  const newShapeId = createShapeId();
  if (
    !safeCreateShape(
      editor,
      {
        id: newShapeId,
        type: "video",
        x,
        y,
        props: {
          assetId: newAssetId,
          w,
          h,
        },
        meta: resolvedMeta,
      },
      false,
    )
  )
    throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));
  if (!safeDeleteShape(editor, shapeId as TLShapeId, false))
    throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));
};
