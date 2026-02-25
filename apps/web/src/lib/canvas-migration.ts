import { AssetRecordType, type Editor, type TLShapeId, createShapeId } from "tldraw";
import { requestCanvasSave } from "./canvas-events";
import type { ImageMeta } from "./image-assets";

// One-time migration: convert legacy video shapes (image shapes with mediaType=video)
// to proper video shapes for inline playback support
export const migrateVideoShapes = (editor: Editor): void => {
  const allShapes = editor.getCurrentPageShapes();
  const legacyVideoShapes = allShapes.filter((shape) => {
    if (shape.type !== "image") return false;
    const meta = shape.meta as ImageMeta | undefined;
    return meta?.mediaType === "video" && meta?.videoUrl;
  });

  if (legacyVideoShapes.length === 0) return;

  for (const shape of legacyVideoShapes) {
    const meta = shape.meta as ImageMeta;
    const { x, y } = shape;
    const props = shape.props as { w: number; h: number };
    const { w, h } = props;

    const newAssetId = AssetRecordType.createId();
    editor.createAssets([
      {
        id: newAssetId,
        type: "video",
        typeName: "asset",
        props: {
          name: "migrated-video.mp4",
          src: meta.videoUrl!,
          w,
          h,
          mimeType: "video/mp4",
          isAnimated: true,
        },
        meta: {},
      },
    ]);

    editor.deleteShape(shape.id as TLShapeId);
    editor.createShape({
      id: createShapeId(),
      type: "video",
      x,
      y,
      props: { assetId: newAssetId, w, h },
      meta: shape.meta,
    });
  }

  requestCanvasSave();
};
