import type { DecomposedLayer } from "@repo/shared";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placeNextToShape } from "@/lib/canvas-placement";
import { pickTopSubjectLayer, sortLayersForCreation } from "@/lib/decompose-client";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import {
  DEFAULT_MAX_IMAGE_SIZE,
  getImageDimensions,
  removePlaceholderShape,
} from "@/lib/image-assets";
import {
  AssetRecordType,
  type Editor,
  type TLImageShape,
  type TLShapeId,
  createShapeId,
} from "tldraw";

// Parameters shared by handlers
interface HandlerDeps {
  editor: Editor;
  t: (key: string, options?: Record<string, unknown>) => string;
}

// Upscale handler — creates a placeholder, calls upscaleImage, replaces on success
export async function runUpscale(
  deps: HandlerDeps,
  opts: {
    imageData: string;
    shapeId: string;
    factor: "x2" | "x4";
    upscaleImage: (url: string, factor: "x2" | "x4") => Promise<{ imageUrl: string }>;
  },
) {
  const { editor, t } = deps;
  const { imageData, shapeId, factor, upscaleImage } = opts;

  const shape = editor.getShape(shapeId as TLShapeId);
  if (!shape || shape.type !== "image") return;
  const imageShape = shape as TLImageShape;

  const pos = placeNextToShape(editor, shapeId, {
    width: imageShape.props.w,
    height: imageShape.props.h,
  });

  const placeholderAssetId = AssetRecordType.createId();
  editor.createAssets([
    {
      id: placeholderAssetId,
      type: "image",
      typeName: "asset",
      props: {
        name: "placeholder",
        src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        w: 1,
        h: 1,
        mimeType: "image/png",
        isAnimated: false,
      },
      meta: {},
    },
  ]);
  const placeholderId = createShapeId();
  editor.createShape({
    id: placeholderId,
    type: "image",
    x: pos.x,
    y: pos.y,
    props: { assetId: placeholderAssetId, w: imageShape.props.w, h: imageShape.props.h },
    meta: sanitizeSerializableMeta({
      source: "generating",
      modelName: `Imagen Upscale (${factor})`,
    }),
  });
  editor.select(placeholderId);

  try {
    const { imageUrl } = await upscaleImage(imageData, factor);

    const dimensions = await getImageDimensions(imageUrl);
    let displayW = dimensions.width;
    let displayH = dimensions.height;
    const maxEdge = Math.max(displayW, displayH);
    if (maxEdge > DEFAULT_MAX_IMAGE_SIZE) {
      const scale = DEFAULT_MAX_IMAGE_SIZE / maxEdge;
      displayW = Math.round(displayW * scale);
      displayH = Math.round(displayH * scale);
    }

    const newAssetId = AssetRecordType.createId();
    editor.createAssets([
      {
        id: newAssetId,
        type: "image",
        typeName: "asset",
        props: {
          name: "upscaled-image.png",
          src: imageUrl,
          w: dimensions.width,
          h: dimensions.height,
          mimeType: "image/png",
          isAnimated: false,
        },
        meta: {},
      },
    ]);

    editor.updateShape({
      id: placeholderId,
      type: "image",
      props: { assetId: newAssetId, w: displayW, h: displayH },
      meta: sanitizeSerializableMeta({
        source: "ai-generated",
        modelId: "imagen-4.0-upscale-preview",
        modelName: `Imagen Upscale (${factor})`,
        generatedAt: Date.now(),
        originalWidth: dimensions.width,
        originalHeight: dimensions.height,
      }),
    });
    editor.select(placeholderId);
    requestCanvasSave();
  } catch (error) {
    removePlaceholderShape(editor, placeholderId);
    const message = error instanceof Error ? error.message : t("floatingToolbar.upscaleFailed");
    alert(message);
  }
}

// Decompose handler — splits an image into layers on the canvas
export async function runDecompose(
  deps: HandlerDeps,
  opts: {
    assetUrl: string;
    shapeId: string;
    shapeW: number;
    shapeH: number;
    decomposeImage: (imageUrl: string) => Promise<{ layers: DecomposedLayer[] }>;
  },
) {
  const { editor, t } = deps;
  const { assetUrl, shapeId, shapeW, shapeH, decomposeImage } = opts;

  const pos = placeNextToShape(editor, shapeId, { width: shapeW, height: shapeH });

  const placeholderAssetId = AssetRecordType.createId();
  editor.createAssets([
    {
      id: placeholderAssetId,
      type: "image",
      typeName: "asset",
      props: {
        name: "placeholder",
        src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        w: 1,
        h: 1,
        mimeType: "image/png",
        isAnimated: false,
      },
      meta: {},
    },
  ]);
  const placeholderId = createShapeId();
  editor.createShape({
    id: placeholderId,
    type: "image",
    x: pos.x,
    y: pos.y,
    props: { assetId: placeholderAssetId, w: shapeW, h: shapeH },
    meta: sanitizeSerializableMeta({
      source: "decomposing",
      modelName: t("floatingToolbar.decompose"),
    }),
  });
  editor.select(placeholderId);

  try {
    const { layers } = await decomposeImage(assetUrl);
    const ordered = sortLayersForCreation(layers);

    // Each layer is placed at its bbox within the source shape's rectangle.
    // Background covers the full rectangle (bbox = 0,0,1,1). Subject layers
    // are pre-cropped server-side to their tight bbox, so the shape w/h
    // is bbox.w × source w / bbox.h × source h.
    const createdIds: string[] = [];
    for (const layer of ordered) {
      const layerW = Math.max(1, Math.round(layer.bbox.w * shapeW));
      const layerH = Math.max(1, Math.round(layer.bbox.h * shapeH));
      const layerX = pos.x + layer.bbox.x * shapeW;
      const layerY = pos.y + layer.bbox.y * shapeH;

      // Background is the only layer that's still a webp from Qwen; subject
      // layers come back as PNGs because we re-encode after alpha crop.
      const isBackground = layer.type === "background";
      const mimeType = isBackground ? "image/webp" : "image/png";
      const ext = isBackground ? "webp" : "png";

      const assetId = AssetRecordType.createId();
      editor.createAssets([
        {
          id: assetId,
          type: "image",
          typeName: "asset",
          props: {
            name: `${layer.type}-layer.${ext}`,
            src: layer.r2Url,
            w: layerW,
            h: layerH,
            mimeType,
            isAnimated: false,
          },
          meta: {},
        },
      ]);
      const layerShapeId = createShapeId();
      editor.createShape({
        id: layerShapeId,
        type: "image",
        x: layerX,
        y: layerY,
        props: { assetId, w: layerW, h: layerH },
        meta: sanitizeSerializableMeta({
          source: "decomposed-layer",
          layerType: layer.type,
          layerIndex: layer.index,
          decompositionSourceId: shapeId,
        }),
      });
      createdIds.push(layerShapeId);
    }

    removePlaceholderShape(editor, placeholderId);

    // Select the top subject layer
    const top = pickTopSubjectLayer(layers);
    if (top) {
      const index = ordered.findIndex((l) => l.r2Url === top.r2Url);
      if (index >= 0) editor.select(createdIds[index] as TLShapeId);
    }

    requestCanvasSave();
  } catch (error) {
    removePlaceholderShape(editor, placeholderId);
    const message =
      error instanceof Error ? error.message : t("floatingToolbar.decomposeFailed");
    alert(message);
  }
}

