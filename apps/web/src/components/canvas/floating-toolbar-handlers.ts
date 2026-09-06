import { requestCanvasSave } from "@/lib/canvas-events";
import { placeNextToShape } from "@/lib/canvas-placement";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import {
  DEFAULT_MAX_IMAGE_SIZE,
  getImageDimensions,
  removePlaceholderShape,
} from "@/lib/image-assets";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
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

// Decompose handler — submits an async decompose task and drops a placeholder.
// The actual layer-shape creation happens in `finalizeDecomposeTask` (store
// side) once the task transitions to `succeeded`.
export async function runDecompose(
  deps: HandlerDeps,
  opts: {
    projectId: string;
    assetUrl: string;
    shapeId: string;
    shapeW: number;
    shapeH: number;
  },
) {
  const { editor, t } = deps;
  const { projectId, assetUrl, shapeId, shapeW, shapeH } = opts;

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
    const store = useGenerationTaskStore.getState();
    const task = await store.submitDecomposeTask({ projectId, imageUrl: assetUrl });
    editor.updateShape({
      id: placeholderId,
      type: "image",
      meta: sanitizeSerializableMeta({
        source: "decomposing",
        modelName: t("floatingToolbar.decompose"),
        decompose: { taskId: task.id, sourceShapeId: shapeId },
      }),
    });
    if (useGenerationTaskStore.getState().currentProjectId === projectId) {
      store.setDecomposeContext(task.id, {
        sourceShapeId: shapeId,
        placeholderShapeId: placeholderId,
      });
    }
    requestCanvasSave();
  } catch (error) {
    removePlaceholderShape(editor, placeholderId);
    const message = error instanceof Error ? error.message : t("floatingToolbar.decomposeFailed");
    alert(message);
  }
}
