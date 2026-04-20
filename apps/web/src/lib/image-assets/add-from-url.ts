import { i18n } from "@/i18n";
import type { GenerationTaskSummary } from "@repo/shared";
import { AssetRecordType, type Editor } from "tldraw";
import { generateNameFromFileName } from "../card-name-utils";
import type { GenerationBinding } from "../generation-binding";
import { sanitizeSerializableMeta } from "../generation-binding";
import { DEFAULT_MAX_IMAGE_SIZE, getImageDimensions } from "../image-assets-helpers";
import type { ImageMeta } from "./sanitize";

// Add image to canvas from URL
export const addImageFromUrl = async (
  editor: Editor,
  imageUrl: string,
  meta?: Partial<ImageMeta>,
  positionOffset?: { x: number; y: number },
) => {
  try {
    // Get image dimensions
    const dimensions = await getImageDimensions(imageUrl);

    // Create asset ID
    const assetId = AssetRecordType.createId();

    // Create asset
    editor.createAssets([
      {
        id: assetId,
        type: "image",
        typeName: "asset",
        props: {
          name: "image.png",
          src: imageUrl,
          w: dimensions.width,
          h: dimensions.height,
          mimeType: "image/png",
          isAnimated: false,
        },
        meta: {},
      },
    ]);

    // Scale to reasonable size (max edge = 320px)
    let width = dimensions.width;
    let height = dimensions.height;
    const maxEdge = Math.max(width, height);

    if (maxEdge > DEFAULT_MAX_IMAGE_SIZE) {
      const scale = DEFAULT_MAX_IMAGE_SIZE / maxEdge;
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    // Get viewport bounds to calculate center
    const viewportBounds = editor.getViewportScreenBounds();
    const baseX = viewportBounds.w / 2 - width / 2;
    const baseY = viewportBounds.h / 2 - height / 2;
    const centerX = baseX + (positionOffset?.x ?? 0);
    const centerY = baseY + (positionOffset?.y ?? 0);

    // Place image at viewport center
    editor.createShape({
      type: "image",
      x: centerX,
      y: centerY,
      props: {
        assetId,
        w: width,
        h: height,
      },
      meta: sanitizeSerializableMeta({
        source: "uploaded",
        name: generateNameFromFileName(meta?.originalFileName, i18n.t("canvas:defaults.image")),
        originalWidth: dimensions.width,
        originalHeight: dimensions.height,
        ...meta,
      }),
    });

    // Reset zoom to 100% at current position
    editor.resetZoom();
  } catch (error) {
    console.error("Failed to add image:", error);
    throw error;
  }
};

// Add video to canvas from URL
export const addVideoFromUrl = async (
  editor: Editor,
  videoUrl: string,
  meta?: Partial<ImageMeta>,
  positionOffset?: { x: number; y: number },
) => {
  try {
    const width = 512;
    const height = 512;

    const assetId = AssetRecordType.createId();
    editor.createAssets([
      {
        id: assetId,
        type: "video",
        typeName: "asset",
        props: {
          name: "video.mp4",
          src: videoUrl,
          w: width,
          h: height,
          mimeType: "video/mp4",
          isAnimated: true,
        },
        meta: {},
      },
    ]);

    const viewportBounds = editor.getViewportScreenBounds();
    const baseX = viewportBounds.w / 2 - width / 2;
    const baseY = viewportBounds.h / 2 - height / 2;
    const x = baseX + (positionOffset?.x ?? 0);
    const y = baseY + (positionOffset?.y ?? 0);

    editor.createShape({
      type: "video",
      x,
      y,
      props: {
        assetId,
        w: width,
        h: height,
      },
      meta: sanitizeSerializableMeta({
        source: "ai-generated",
        mediaType: "video",
        videoUrl,
        ...meta,
      }),
    });
  } catch (error) {
    console.error("Failed to add video:", error);
    throw error;
  }
};

const MULTI_RESULT_GAP_PX = 24;

export async function placeTaskResultsAtViewport(
  editor: Editor,
  task: GenerationTaskSummary,
): Promise<void> {
  const results = task.results ?? [];
  if (results.length === 0) {
    return;
  }

  let cumulativeX = 0;

  for (let i = 0; i < results.length; i += 1) {
    const result = results[i];
    const binding: GenerationBinding = {
      version: 1,
      taskId: task.id,
      outputIndex: i,
      status: "applied",
      mediaType: result.mediaType,
      mediaId: result.mediaId,
    };
    const meta: Partial<ImageMeta> = {
      generation: binding,
      mediaType: result.mediaType,
      imageId: result.mediaId,
    };
    const offset = { x: cumulativeX, y: 0 };

    if (result.mediaType === "image") {
      await addImageFromUrl(editor, result.url, meta, offset);
    } else {
      await addVideoFromUrl(editor, result.url, meta, offset);
    }

    // Advance for the next result. Fixed step; acceptable overlap with prior shape — user can re-arrange.
    cumulativeX += 320 + MULTI_RESULT_GAP_PX;
  }
}
