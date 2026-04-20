import { i18n } from "@/i18n";
import { AssetRecordType, type Editor } from "tldraw";
import { findNonOverlappingPosition } from "../canvas-position";
import { generateNameFromFileName } from "../card-name-utils";
import { sanitizeSerializableMeta } from "../generation-binding";
import { DEFAULT_MAX_IMAGE_SIZE, getImageDimensions } from "../image-assets-helpers";
import type { ImageMeta } from "./sanitize";

// Add image to canvas from URL. Shape is placed at the next non-overlapping
// page-coordinate slot relative to the viewport center — so calling this
// twice in a row won't stack images.
export const addImageFromUrl = async (
  editor: Editor,
  imageUrl: string,
  meta?: Partial<ImageMeta>,
) => {
  try {
    const dimensions = await getImageDimensions(imageUrl);

    const assetId = AssetRecordType.createId();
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

    const { x, y } = findNonOverlappingPosition(editor, [], width, height);

    editor.createShape({
      type: "image",
      x,
      y,
      props: { assetId, w: width, h: height },
      meta: sanitizeSerializableMeta({
        source: "uploaded",
        name: generateNameFromFileName(meta?.originalFileName, i18n.t("canvas:defaults.image")),
        originalWidth: dimensions.width,
        originalHeight: dimensions.height,
        ...meta,
      }),
    });
  } catch (error) {
    console.error("Failed to add image:", error);
    throw error;
  }
};

// Add video to canvas from URL. Shape is placed at the next non-overlapping
// page-coordinate slot relative to the viewport center.
export const addVideoFromUrl = async (
  editor: Editor,
  videoUrl: string,
  meta?: Partial<ImageMeta>,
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

    const { x, y } = findNonOverlappingPosition(editor, [], width, height);

    editor.createShape({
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
  } catch (error) {
    console.error("Failed to add video:", error);
    throw error;
  }
};
