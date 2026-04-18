import { i18n } from "@/i18n";
import { AssetRecordType, type Editor } from "tldraw";
import { generateNameFromFileName } from "../card-name-utils";
import { DEFAULT_MAX_IMAGE_SIZE, getImageDimensions } from "../image-assets-helpers";
import type { ImageMeta } from "./sanitize";

// Add image to canvas from URL
export const addImageFromUrl = async (
  editor: Editor,
  imageUrl: string,
  meta?: Partial<ImageMeta>,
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
    const centerX = viewportBounds.w / 2 - width / 2;
    const centerY = viewportBounds.h / 2 - height / 2;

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
      meta: {
        source: "uploaded",
        name: generateNameFromFileName(meta?.originalFileName, i18n.t("canvas:defaults.image")),
        originalWidth: dimensions.width,
        originalHeight: dimensions.height,
        ...meta,
      } as ImageMeta,
    });

    // Reset zoom to 100% at current position
    editor.resetZoom();
  } catch (error) {
    console.error("Failed to add image:", error);
    throw error;
  }
};
