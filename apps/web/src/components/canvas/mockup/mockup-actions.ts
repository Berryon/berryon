import {
  AssetRecordType,
  createShapeId,
  type Editor,
  type TLAssetId,
  type TLImageShape,
  type TLShapeId,
} from "tldraw";
import { i18n } from "@/i18n";
import { requestCanvasSave } from "@/lib/canvas-events";
import { placePlaceholderNextToShape } from "@/lib/canvas-placement";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { createPlaceholderShape, type ImageMeta } from "@/lib/image-assets";
import { prepareMockupSurface } from "@/lib/mockup/mockup-surface-maps";
import { renderMockupCompositeFile } from "@/lib/mockup/webgl-mockup-engine";
import {
  MOCKUP_SHAPE_TYPE,
  parseMockupDecals,
  type TLMockupShape,
} from "@/lib/shapes/mockup/mockup-types";
import { useAgentStore } from "@/stores/use-agent-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { useMockupStore } from "@/stores/use-mockup-store";
import { getClosestSeedreamAspectRatio } from "../annotation-edit-utils";
import { toDirectGenerationMessages } from "../chat-direct-generation-history";
import { uploadReferenceImageFile } from "../reference-image-upload";

/**
 * Converts a selected canvas image shape in-place into an interactive 3D Mockup surface.
 * Preserves position, dimensions, rotation, parent, and sourceAssetId so it can be reverted.
 */
export async function convertImageShapeToMockup(input: {
  editor: Editor;
  shapeId: TLShapeId;
  projectId: string | null;
}): Promise<TLShapeId | null> {
  const { editor, shapeId, projectId } = input;
  const shape = editor.getShape(shapeId);
  if (shape?.type !== "image") return null;
  const imageShape = shape as TLImageShape;
  const asset = imageShape.props.assetId ? editor.getAsset(imageShape.props.assetId) : null;
  const baseUrl = asset?.type === "image" ? asset.props.src : null;
  if (!baseUrl) return null;

  const meta = imageShape.meta as ImageMeta | undefined;
  const naturalW =
    asset?.type === "image" && asset.props.w ? asset.props.w : Math.round(imageShape.props.w);
  const naturalH =
    asset?.type === "image" && asset.props.h ? asset.props.h : Math.round(imageShape.props.h);

  const mockupId = createShapeId();
  const baseName =
    meta?.name || meta?.originalFileName?.replace(/\.[a-z0-9]{2,5}$/i, "") || "Mockup";

  editor.run(() => {
    editor.createShape<TLMockupShape>({
      id: mockupId,
      type: MOCKUP_SHAPE_TYPE,
      parentId: imageShape.parentId,
      index: imageShape.index,
      x: imageShape.x,
      y: imageShape.y,
      rotation: imageShape.rotation,
      props: {
        w: imageShape.props.w,
        h: imageShape.props.h,
        baseUrl,
        name: baseName,
        sourceAssetId: imageShape.props.assetId ?? "",
        naturalW,
        naturalH,
        decalsJson: "[]",
        surfaceMode: "loading",
      },
      meta: sanitizeSerializableMeta({
        name: baseName,
        sourceImageMeta: meta ? { name: meta.name, originalFileName: meta.originalFileName } : {},
      }),
    });
    editor.deleteShape(imageShape.id);
    editor.select(mockupId);
  });
  requestCanvasSave();

  useMockupStore.getState().setSelectedDecalId(null);

  // Prepare depth + shading + foreground masks in background; shape updates automatically when ready
  void prepareMockupSurface({ projectId, imageUrl: baseUrl })
    .then((prepared) => {
      const current = editor.getShape(mockupId) as TLMockupShape | undefined;
      if (!current || current.type !== MOCKUP_SHAPE_TYPE) return;
      editor.updateShape<TLMockupShape>({
        id: mockupId,
        type: MOCKUP_SHAPE_TYPE,
        props: {
          surfaceMode: prepared.mode,
          naturalW: prepared.naturalWidth,
          naturalH: prepared.naturalHeight,
        },
      });
    })
    .catch(() => {
      const current = editor.getShape(mockupId) as TLMockupShape | undefined;
      if (!current || current.type !== MOCKUP_SHAPE_TYPE) return;
      editor.updateShape<TLMockupShape>({
        id: mockupId,
        type: MOCKUP_SHAPE_TYPE,
        props: { surfaceMode: "client-fallback" },
      });
    });

  return mockupId;
}

/** Reverts a Mockup shape back into the original untouched image shape. */
export function revertMockupToImageShape(
  editor: Editor,
  mockupShapeId: TLShapeId,
): TLShapeId | null {
  const shape = editor.getShape(mockupShapeId) as TLMockupShape | undefined;
  if (!shape || shape.type !== MOCKUP_SHAPE_TYPE) return null;

  let assetId = shape.props.sourceAssetId as TLAssetId | "";
  if (!assetId || !editor.getAsset(assetId)) {
    assetId = AssetRecordType.createId();
    editor.createAssets([
      {
        id: assetId,
        type: "image",
        typeName: "asset",
        props: {
          name: shape.props.name || "Image",
          src: shape.props.baseUrl,
          w: shape.props.naturalW || Math.round(shape.props.w),
          h: shape.props.naturalH || Math.round(shape.props.h),
          mimeType: "image/png",
          isAnimated: false,
        },
        meta: {},
      },
    ]);
  }

  const nextImageId = createShapeId();
  editor.run(() => {
    editor.createShape<TLImageShape>({
      id: nextImageId,
      type: "image",
      parentId: shape.parentId,
      index: shape.index,
      x: shape.x,
      y: shape.y,
      rotation: shape.rotation,
      props: {
        w: shape.props.w,
        h: shape.props.h,
        assetId,
      },
      meta: sanitizeSerializableMeta({
        name: shape.props.name || "Image",
        source: "uploaded",
      }),
    });
    editor.deleteShape(shape.id);
    editor.select(nextImageId);
  });
  useMockupStore.getState().setSelectedDecalId(null);
  requestCanvasSave();
  return nextImageId;
}

/**
 * Instant 0-credit Rasterize: renders the live WebGL mockup at full resolution,
 * uploads cleanly to R2, and places the baked PNG image right onto the canvas.
 */
export async function rasterizeMockupShape(input: {
  editor: Editor;
  mockupShapeId: TLShapeId;
  projectId: string;
}): Promise<TLShapeId | null> {
  const { editor, mockupShapeId, projectId } = input;
  const shape = editor.getShape(mockupShapeId) as TLMockupShape | undefined;
  if (!shape || shape.type !== MOCKUP_SHAPE_TYPE) return null;

  const decals = parseMockupDecals(shape.props.decalsJson);
  const surface = await prepareMockupSurface({ projectId, imageUrl: shape.props.baseUrl });
  const safeBaseName = (shape.props.name || "mockup").replace(/[^a-zA-Z0-9_-]+/g, "-");
  const { file, width, height } = await renderMockupCompositeFile({
    surface,
    decals,
    maxEdge: 2048,
    fileName: `${safeBaseName}-mockup.png`,
  });

  const uploaded = await uploadReferenceImageFile({ projectId, file });
  const assetId = AssetRecordType.createId();
  const nextId = createShapeId();

  const bounds = editor.getShapePageBounds(shape.id);
  const x = bounds ? bounds.x + bounds.w + 36 : shape.x + shape.props.w + 36;
  const y = bounds ? bounds.y : shape.y;

  editor.run(() => {
    editor.createAssets([
      {
        id: assetId,
        type: "image",
        typeName: "asset",
        props: {
          name: `${shape.props.name || "Mockup"} (Mockup)`,
          src: uploaded.r2Url,
          w: width,
          h: height,
          mimeType: "image/png",
          isAnimated: false,
        },
        meta: {},
      },
    ]);
    editor.createShape<TLImageShape>({
      id: nextId,
      type: "image",
      x,
      y,
      props: {
        w: shape.props.w,
        h: shape.props.h,
        assetId,
      },
      meta: sanitizeSerializableMeta({
        name: `${shape.props.name || "Mockup"} (Mockup)`,
        source: "uploaded",
      }),
    });
    editor.select(nextId);
  });
  requestCanvasSave();
  return nextId;
}

export const MOCKUP_POLISH = {
  model: "seedream-5-pro",
  imageSize: "2K",
  numberOfImages: 1,
} as const;

/**
 * Optional 1-click AI Studio Polish: submits the live WebGL mockup composite together with
 * the clean base photo to the image generation pipeline so micro-textures (fabric weave,
 * ceramic glaze, creases, studio reflections) blend at photorealistic print quality.
 */
export async function submitMockupAiPolish(input: {
  approvedMicroUsd?: number;
  editor: Editor;
  mockupShapeId: TLShapeId;
  projectId: string;
}): Promise<boolean> {
  const { editor, mockupShapeId, projectId } = input;
  const shape = editor.getShape(mockupShapeId) as TLMockupShape | undefined;
  if (!shape || shape.type !== MOCKUP_SHAPE_TYPE) return false;

  const decals = parseMockupDecals(shape.props.decalsJson);
  if (decals.length === 0) return false;

  const surface = await prepareMockupSurface({ projectId, imageUrl: shape.props.baseUrl });
  const { file, width, height } = await renderMockupCompositeFile({
    surface,
    decals,
    maxEdge: 1536,
    fileName: "mockup-guide.png",
  });
  const uploadedGuide = await uploadReferenceImageFile({ projectId, file });

  const aspectRatio = getClosestSeedreamAspectRatio(width, height);
  const prompt = [
    "Reference image 1 is the clean original product photograph.",
    "Reference image 2 shows the exact graphic mockup placement, scale, angle, and surface wrapping requested by the designer.",
    "Produce a photorealistic final product photograph where the graphic from reference image 2 is physically printed or embossed onto the surface in reference image 1.",
    "Match the exact surface texture, fabric weave or material grain, natural folds, creases, ambient occlusion, shadows, and specular reflections.",
    "Keep the product shape, background, lighting, and everything outside the graphic completely identical to reference image 1.",
  ].join("\n");

  const { submitImageTask, bindTask } = useGenerationTaskStore.getState();
  const task = await submitImageTask(
    {
      projectId,
      prompt,
      ...MOCKUP_POLISH,
      aspectRatio,
      referenceImages: [shape.props.baseUrl, uploadedGuide.r2Url],
    },
    input.approvedMicroUsd,
  );

  const placeholderId = createPlaceholderShape(editor, {
    taskId: task.id,
    outputIndex: 0,
    aspectRatio,
    modelId: MOCKUP_POLISH.model,
    modelName: i18n.isInitialized
      ? i18n.t("canvas:mockup.aiPolish", { defaultValue: "AI Polish" })
      : "AI Polish",
    prompt: `Mockup Polish · ${shape.props.name || "Mockup"}`,
    imageSize: MOCKUP_POLISH.imageSize,
    mediaType: "image",
    source: "generating",
    position: placePlaceholderNextToShape(editor, shape.id, aspectRatio),
  });
  bindTask(task, placeholderId);
  useAgentStore
    .getState()
    .appendNewerMessages(
      projectId,
      toDirectGenerationMessages(
        [task],
        new Map([[task.id, `Mockup Polish · ${shape.props.name || "Mockup"}`]]),
      ),
    );
  requestCanvasSave();
  return true;
}
