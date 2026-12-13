import type { Editor, TLImageShape, TLShapeId } from "tldraw";
import { readImageFlipState } from "@/lib/image-adjustments";
import type { ImageMeta } from "@/lib/image-assets";
import {
  applyPinFrameFlip,
  getPinImageLayout,
  type PinImageLayout,
  type ShapePageTransform,
} from "@/lib/image-pin-geometry";
import { styledImageContent } from "@/lib/image-shape-util";
import { canvasVectorStyleSchema } from "@/lib/shapes/vector-box";
import { usesNativeImageEditing } from "./media-interaction-policy";

export interface ShapePinGeometry {
  shape: TLImageShape;
  transform: ShapePageTransform;
  layout: PinImageLayout;
  /** Canonical uploaded resource of the original image, when the shape has one. */
  imageUrl: string | null;
  label: string;
}

const UNREADY_SOURCES = new Set(["uploading", "generating", "decomposing", "draft"]);

/** Mirror each canvas image render path so pins land on the pixels the designer sees. */
function pinLayout(shape: TLImageShape, natural: { w: number; h: number }): PinImageLayout {
  const size = { w: shape.props.w, h: shape.props.h };
  const meta = shape.meta as Record<string, unknown>;
  const native = {
    crop: shape.props.crop,
    flipX: shape.props.flipX,
    flipY: shape.props.flipY,
    mode: { kind: "native" } as const,
  };
  if (canvasVectorStyleSchema.safeParse(meta.imageStyle).success) {
    const content = styledImageContent(shape, natural);
    const inner = getPinImageLayout({
      size: { w: content.shape.props.w, h: content.shape.props.h },
      natural,
      ...native,
    });
    return {
      ...inner,
      size,
      imageRect: {
        ...inner.imageRect,
        x: inner.imageRect.x + content.x,
        y: inner.imageRect.y + content.y,
      },
    };
  }
  const name = typeof meta.name === "string" ? meta.name : "";
  if (usesNativeImageEditing(meta) || !name) return getPinImageLayout({ size, natural, ...native });
  return getPinImageLayout({
    size,
    natural,
    mode: shape.props.crop ? { kind: "cover" } : { kind: "contain", alignX: 0.5, alignY: 0.5 },
  });
}

export function getShapePinGeometry(editor: Editor, shapeId: string): ShapePinGeometry | null {
  const shape = editor.getShape(shapeId as TLShapeId);
  if (shape?.type !== "image") return null;
  const image = shape as TLImageShape;
  const asset = image.props.assetId ? editor.getAsset(image.props.assetId) : undefined;
  const natural =
    asset?.type === "image" && asset.props.w && asset.props.h
      ? { w: asset.props.w, h: asset.props.h }
      : { w: image.props.w, h: image.props.h };
  const meta = image.meta as unknown as ImageMeta | undefined;
  const src = asset?.type === "image" ? asset.props.src : null;
  const imageUrl =
    src?.startsWith("https://") && !UNREADY_SOURCES.has(String(meta?.source ?? "")) ? src : null;
  const page = editor.getShapePageTransform(image.id).decompose();
  return {
    shape: image,
    transform: { x: page.x, y: page.y, rotation: page.rotation },
    layout: applyPinFrameFlip(pinLayout(image, natural), readImageFlipState(image.meta)),
    imageUrl,
    label:
      [meta?.name, meta?.originalFileName]
        .find((value): value is string => typeof value === "string" && value.trim().length > 0)
        ?.trim()
        .replace(/\.[a-z0-9]{2,5}$/i, "") ?? "",
  };
}
