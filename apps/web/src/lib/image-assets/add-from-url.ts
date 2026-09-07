import { AssetRecordType, createShapeId, type Editor } from "tldraw";
import { i18n } from "@/i18n";
import { findNonOverlappingPosition } from "../canvas-position";
import { generateNameFromFileName } from "../card-name-utils";
import { sanitizeSerializableMeta } from "../generation-binding";
import { DEFAULT_MAX_IMAGE_SIZE, getImageDimensions } from "../image-assets-helpers";
import { safeCreateAssets, safeCreateShape } from "../safe-tldraw";
import type { ImageMeta } from "./sanitize";

export interface PlacedBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface AddFromUrlOptions {
  position?: { x: number; y: number };
}

// Add an image to the canvas from a URL. If `options.position` is supplied,
// the shape is placed exactly there; otherwise findNonOverlappingPosition
// picks a spot. Returns the final placed box so callers can chain placements.
export const addImageFromUrl = async (
  editor: Editor,
  imageUrl: string,
  meta?: Partial<ImageMeta>,
  options?: AddFromUrlOptions,
): Promise<PlacedBox> => {
  try {
    const dimensions = await getImageDimensions(imageUrl);

    const assetId = AssetRecordType.createId();
    safeCreateAssets(editor, [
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

    const { x, y } = options?.position ?? findNonOverlappingPosition(editor, [], width, height);

    safeCreateShape(editor, {
      id: createShapeId(),
      type: "image",
      x,
      y,
      props: { assetId, w: width, h: height },
      meta: sanitizeSerializableMeta({
        source: "uploaded",
        name:
          meta?.name ??
          generateNameFromFileName(meta?.originalFileName, i18n.t("canvas:defaults.image")),
        originalWidth: dimensions.width,
        originalHeight: dimensions.height,
        ...meta,
      }),
    });

    return { x, y, width, height };
  } catch (error) {
    console.error("Failed to add image:", error);
    throw error;
  }
};

// Add a video to the canvas from a URL. Same placement semantics as addImageFromUrl.
export const addVideoFromUrl = async (
  editor: Editor,
  videoUrl: string,
  meta?: Partial<ImageMeta>,
  options?: AddFromUrlOptions,
): Promise<PlacedBox> => {
  try {
    const width = 512;
    const height = 512;

    const assetId = AssetRecordType.createId();
    safeCreateAssets(editor, [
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

    const { x, y } = options?.position ?? findNonOverlappingPosition(editor, [], width, height);

    safeCreateShape(editor, {
      id: createShapeId(),
      type: "video",
      x,
      y,
      props: { assetId, w: width, h: height },
      meta: sanitizeSerializableMeta({
        source: "ai-generated",
        mediaType: "video",
        videoUrl,
        ...meta,
      }),
    });

    return { x, y, width, height };
  } catch (error) {
    console.error("Failed to add video:", error);
    throw error;
  }
};
