import { createShapeId, type Editor, type TLImageShape, type TLShapeId } from "tldraw";
import { i18n } from "@/i18n";
import { normalizeAspectRatio } from "@/lib/aspect-ratio";
import { sanitizeSerializableMeta, writeGenerationBinding } from "@/lib/generation-binding";
import type { ImageMeta } from "@/lib/image-assets/sanitize";
import { getResizedPlaceholderFrame } from "@/lib/placeholder-layout";
import { safeCreateShape, safeDeleteShape } from "@/lib/safe-tldraw";
import { SVG_SHAPE_TYPE } from "@/lib/shapes/svg/svg-shape-util";
import { sanitizeSvgDocument } from "./svg-sanitize";

/**
 * Fetch and sanitize an SVG generation result, replacing the pending image
 * placeholder with a native `svg` shape carrying a resolved generation binding.
 */
export async function updatePlaceholderWithSvg(
  editor: Editor,
  shapeId: string,
  svgUrl: string,
  mediaId?: string,
  metaOverride?: Partial<ImageMeta>,
  knownDimensions?: { width: number; height: number },
): Promise<void> {
  const initialShape = editor.getShape<TLImageShape>(shapeId as TLShapeId);
  if (initialShape?.type !== "image") return;

  const response = await fetch(svgUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch SVG result: ${response.status}`);
  }
  const rawSvg = await response.text();
  const sanitized = sanitizeSvgDocument(rawSvg);
  if (!sanitized) {
    throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));
  }

  const shape = editor.getShape<TLImageShape>(shapeId as TLShapeId);
  if (shape?.type !== "image") return;
  if (shape.props.assetId !== initialShape.props.assetId) return;
  const initialMeta = initialShape.meta as ImageMeta;
  const currentMeta = shape.meta as ImageMeta;
  if (
    currentMeta.generation?.taskId !== initialMeta.generation?.taskId ||
    currentMeta.generation?.outputIndex !== initialMeta.generation?.outputIndex ||
    currentMeta.taskId !== initialMeta.taskId
  ) {
    return;
  }

  const naturalW = knownDimensions?.width || sanitized.width || 512;
  const naturalH = knownDimensions?.height || sanitized.height || 512;
  const frame = shape.props.crop
    ? { x: shape.x, y: shape.y, w: shape.props.w, h: shape.props.h }
    : getResizedPlaceholderFrame(
        {
          x: shape.x,
          y: shape.y,
          w: shape.props.w,
          h: shape.props.h,
          rotation: shape.rotation,
        },
        {
          aspectRatio: `${naturalW}:${naturalH}`,
          mediaType: "image",
          baseSize: Math.max(shape.props.w, shape.props.h),
        },
      );

  const rawName = metaOverride?.name || currentMeta.name || "Vector";
  const cleanName = rawName.replace(/\.(png|jpe?g|webp|gif|svg)$/i, "") || "Vector";

  const newMeta = sanitizeSerializableMeta({
    source: "ai-generated",
    name: cleanName,
    mediaType: "image",
    modelId: currentMeta.modelId,
    modelName: currentMeta.modelName,
    prompt: currentMeta.prompt,
    aspectRatio: normalizeAspectRatio(`${naturalW}:${naturalH}`),
    imageSize: currentMeta.imageSize ?? "1K",
    generatedAt: Date.now(),
    ...metaOverride,
    imageId: metaOverride?.imageId ?? mediaId,
    r2Url: svgUrl,
    naturalWidth: naturalW,
    naturalHeight: naturalH,
    originalWidth: metaOverride?.originalWidth ?? naturalW,
    originalHeight: metaOverride?.originalHeight ?? naturalH,
  });

  const currentBinding =
    currentMeta.generation?.status === "pending" ? currentMeta.generation : undefined;
  const resolvedMeta =
    currentBinding && !metaOverride?.generation
      ? writeGenerationBinding(newMeta, {
          ...currentBinding,
          status: "succeeded",
          mediaId,
        })
      : newMeta;

  const newShapeId = createShapeId();
  if (
    !safeCreateShape(
      editor,
      {
        id: newShapeId,
        parentId: shape.parentId,
        type: SVG_SHAPE_TYPE,
        x: frame.x,
        y: frame.y,
        rotation: shape.rotation,
        props: {
          w: frame.w,
          h: frame.h,
          svgText: sanitized.svgText,
          name: cleanName,
        },
        meta: resolvedMeta,
      },
      false,
    )
  ) {
    throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));
  }
  if (!safeDeleteShape(editor, shapeId as TLShapeId, false)) {
    throw new Error(i18n.t("canvas:errors.generationCanvasFailed"));
  }
}
