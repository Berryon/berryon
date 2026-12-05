import type { Editor, TLImageShape } from "tldraw";
import type { ImageMeta } from "@/lib/image-assets";

export type ExpandRatioPreset =
  | "original"
  | "1:1"
  | "3:4"
  | "2:3"
  | "9:16"
  | "4:3"
  | "3:2"
  | "16:9"
  | "4:5"
  | "5:4";

export type ExpandScale = "1" | "1.25" | "1.5" | "2";

export interface SourceDimensions {
  width: number;
  height: number;
}

export interface ExpandGeometry {
  sourceWidth: number;
  sourceHeight: number;
  targetWidth: number;
  targetHeight: number;
  offsetX: number;
  offsetY: number;
}

export interface PageRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ExpandPreviewRects {
  target: PageRect;
  source: PageRect;
}

export const MAX_EXPAND_PIXELS = 17_000_000;
export const EXPAND_MODEL_ID = "fal-ai/flux-2-pro/outpaint";
export const EXPAND_MODEL_NAME = "Flux 2 Pro Outpaint";

export function getExpandModelName(modelId: string | null | undefined): string {
  switch (modelId) {
    case "fal-ai/nano-banana-2/edit":
      return "Nano Banana 2 Edit";
    case "fal-ai/flux-2-pro/outpaint":
      return "Flux 2 Pro Outpaint";
    default:
      return EXPAND_MODEL_NAME;
  }
}

export const EXPAND_SCALE_OPTIONS: ExpandScale[] = ["1", "1.25", "1.5", "2"];

export const EXPAND_RATIO_OPTIONS: ExpandRatioPreset[] = [
  "original",
  "1:1",
  "3:4",
  "2:3",
  "9:16",
  "4:3",
  "3:2",
  "16:9",
  "4:5",
  "5:4",
];

const RATIO_VALUES: Partial<Record<ExpandRatioPreset, number>> = {
  "1:1": 1,
  "3:4": 3 / 4,
  "2:3": 2 / 3,
  "9:16": 9 / 16,
  "4:3": 4 / 3,
  "3:2": 3 / 2,
  "16:9": 16 / 9,
  "4:5": 4 / 5,
  "5:4": 5 / 4,
};

export function getSourceDimensions(
  editor: Editor,
  shape: TLImageShape | null,
  meta: ImageMeta | null,
): SourceDimensions | null {
  if (meta?.originalWidth && meta.originalHeight) {
    return { width: meta.originalWidth, height: meta.originalHeight };
  }
  if (!shape) return null;
  const asset = shape.props.assetId ? editor.getAsset(shape.props.assetId) : null;
  const assetProps = asset?.type === "image" ? asset.props : null;
  return {
    width: assetProps?.w || shape.props.w,
    height: assetProps?.h || shape.props.h,
  };
}

export function buildExpandGeometry(
  source: SourceDimensions,
  ratioPreset: ExpandRatioPreset,
  scale: ExpandScale,
): ExpandGeometry {
  const multiplier = Number(scale);
  const minWidth = Math.round(source.width * multiplier);
  const minHeight = Math.round(source.height * multiplier);
  const ratio =
    ratioPreset === "original" ? source.width / source.height : RATIO_VALUES[ratioPreset];
  let targetWidth = minWidth;
  let targetHeight = minHeight;

  if (ratio) {
    if (targetWidth / targetHeight > ratio) {
      targetHeight = Math.round(targetWidth / ratio);
    } else {
      targetWidth = Math.round(targetHeight * ratio);
    }
  }

  targetWidth = Math.max(targetWidth, source.width);
  targetHeight = Math.max(targetHeight, source.height);

  return {
    sourceWidth: source.width,
    sourceHeight: source.height,
    targetWidth,
    targetHeight,
    offsetX: Math.floor((targetWidth - source.width) / 2),
    offsetY: Math.floor((targetHeight - source.height) / 2),
  };
}

export function isNoopExpandGeometry(geometry: ExpandGeometry): boolean {
  return (
    geometry.targetWidth === geometry.sourceWidth &&
    geometry.targetHeight === geometry.sourceHeight &&
    geometry.offsetX === 0 &&
    geometry.offsetY === 0
  );
}

export function isExpandGeometryTooLarge(geometry: ExpandGeometry): boolean {
  return geometry.targetWidth * geometry.targetHeight > MAX_EXPAND_PIXELS;
}

export function getExpandPreviewRects(sourceBounds: PageRect, geometry: ExpandGeometry) {
  const scaleX = sourceBounds.w / geometry.sourceWidth;
  const scaleY = sourceBounds.h / geometry.sourceHeight;
  const target: PageRect = {
    x: sourceBounds.x - geometry.offsetX * scaleX,
    y: sourceBounds.y - geometry.offsetY * scaleY,
    w: geometry.targetWidth * scaleX,
    h: geometry.targetHeight * scaleY,
  };
  return { target, source: sourceBounds };
}

export function pageRectToScreen(editor: Editor, rect: PageRect): PageRect {
  const topLeft = editor.pageToScreen({ x: rect.x, y: rect.y });
  const bottomRight = editor.pageToScreen({ x: rect.x + rect.w, y: rect.y + rect.h });
  return {
    x: topLeft.x,
    y: topLeft.y,
    w: bottomRight.x - topLeft.x,
    h: bottomRight.y - topLeft.y,
  };
}
