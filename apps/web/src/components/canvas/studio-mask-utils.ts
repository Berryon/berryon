import {
  clampNanoBanana3InpaintDimensions,
  isValidNanoBanana3MaskAspectRatio,
  type LayerBoundingBox,
  NANO_BANANA_3_INPAINT_MAX_PIXELS,
  type RecognizePointBbox,
  type TextLineEdit,
} from "@repo/shared";
import type { Editor, TLImageShape } from "tldraw";
import { loadCdnImage } from "@/lib/cdn-image";
import type { NormalizedPoint } from "./annotation-edit-types";

export type StudioTab = "object" | "mask" | "annotate" | "text";
export type StudioImageCrop = TLImageShape["props"]["crop"];

export interface NormalizedBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StudioMaskStroke {
  mode: "paint" | "erase";
  /** Brush diameter as a fraction of `Math.min(width, height)` in `[0.005, 0.35]`. */
  sizeNormalized: number;
  points: NormalizedPoint[];
}

export interface StudioTextRow {
  id: string;
  original: string;
  value: string;
  bbox?: LayerBoundingBox;
  deleted?: boolean;
}

export interface MaskRenderErrorMessages {
  encodeFailed?: string;
  contextFailed?: string;
}

export const OBJECT_RECOLOR_SWATCHES = [
  "#EF4444",
  "#F97316",
  "#EAB308",
  "#22C55E",
  "#06B6D4",
  "#2563EB",
  "#7C3AED",
  "#18181B",
  "#F8FAFC",
] as const;

const FALLBACK_OBJECT_PROMPT_LABEL = "the selected foreground object";

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function clampBox(x1: number, y1: number, x2: number, y2: number): NormalizedBox {
  const left = clampUnit(Math.min(x1, x2));
  const top = clampUnit(Math.min(y1, y2));
  const right = clampUnit(Math.max(x1, x2));
  const bottom = clampUnit(Math.max(y1, y2));
  return {
    x: left,
    y: top,
    w: Math.max(0, right - left),
    h: Math.max(0, bottom - top),
  };
}

/** Resolves an image shape's natural pixel dimensions once from its asset (or falls back to display props). */
export function resolveShapeNaturalDimensions(
  editor: Pick<Editor, "getAsset">,
  shape: TLImageShape | null,
): { width: number; height: number } {
  const asset = shape?.props.assetId ? editor.getAsset(shape.props.assetId) : null;
  if (asset?.type === "image" && asset.props.w && asset.props.h) {
    return {
      width: Math.max(1, Math.round(asset.props.w)),
      height: Math.max(1, Math.round(asset.props.h)),
    };
  }
  return {
    width: Math.max(1, Math.round(shape?.props.w ?? 1024)),
    height: Math.max(1, Math.round(shape?.props.h ?? 1024)),
  };
}

export function getStudioMaskCapability(naturalWidth: number, naturalHeight: number) {
  return {
    aspectRatioValid: isValidNanoBanana3MaskAspectRatio(naturalWidth, naturalHeight),
    isDownscaledTo2k: naturalWidth * naturalHeight > NANO_BANANA_3_INPAINT_MAX_PIXELS,
    clampedDimensions: clampNanoBanana3InpaintDimensions(naturalWidth, naturalHeight),
  };
}

/** Clamps exported mask canvas dimensions to <= 4,194,304 px (avoids iOS Safari 16.7MP canvas crash). */
export function getExportMaskCanvasDimensions(
  naturalWidth: number,
  naturalHeight: number,
): { width: number; height: number } {
  return clampNanoBanana3InpaintDimensions(
    Math.max(1, Math.round(naturalWidth)),
    Math.max(1, Math.round(naturalHeight)),
  );
}

/** Maps a normalized point in cropped display `[0..1]` space into full-asset `[0..1]` space. */
export function mapDisplayPointToAsset(
  pt: NormalizedPoint,
  crop?: StudioImageCrop,
): NormalizedPoint {
  const px = clampUnit(pt.x);
  const py = clampUnit(pt.y);
  if (!crop) return { x: px, y: py };
  const cropW = Math.max(1e-6, crop.bottomRight.x - crop.topLeft.x);
  const cropH = Math.max(1e-6, crop.bottomRight.y - crop.topLeft.y);
  return {
    x: clampUnit(crop.topLeft.x + px * cropW),
    y: clampUnit(crop.topLeft.y + py * cropH),
  };
}

/** Maps a normalized rect in cropped display `[0..1]` space into full-asset `[0..1]` space. */
export function mapDisplayRectToAsset(rect: NormalizedBox, crop?: StudioImageCrop): NormalizedBox {
  const tl = mapDisplayPointToAsset({ x: rect.x, y: rect.y }, crop);
  const br = mapDisplayPointToAsset({ x: rect.x + rect.w, y: rect.y + rect.h }, crop);
  return clampBox(tl.x, tl.y, br.x, br.y);
}

/**
 * Projects a normalized full-asset `[0..1]` rect into cropped display `[0..1]` space.
 * Returns `null` if the rect lies completely outside the visible crop region.
 */
export function mapAssetRectToDisplay(
  rect: NormalizedBox,
  crop?: StudioImageCrop,
): NormalizedBox | null {
  if (!crop) return clampBox(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
  const cropW = crop.bottomRight.x - crop.topLeft.x;
  const cropH = crop.bottomRight.y - crop.topLeft.y;
  if (cropW <= 0 || cropH <= 0) return null;
  const x1 = (rect.x - crop.topLeft.x) / cropW;
  const y1 = (rect.y - crop.topLeft.y) / cropH;
  const x2 = (rect.x + rect.w - crop.topLeft.x) / cropW;
  const y2 = (rect.y + rect.h - crop.topLeft.y) / cropH;
  if (x2 <= 0 || y2 <= 0 || x1 >= 1 || y1 >= 1) return null;
  const mapped = clampBox(x1, y1, x2, y2);
  return mapped.w > 0 && mapped.h > 0 ? mapped : null;
}

/** Remaps display-space mask strokes into full-asset space for cropped shapes. */
export function mapDisplayStrokesToAsset(
  strokes: readonly StudioMaskStroke[],
  crop?: StudioImageCrop,
  assetDims?: { width: number; height: number },
): StudioMaskStroke[] {
  if (!crop) return [...strokes];
  const cropW = crop.bottomRight.x - crop.topLeft.x;
  const cropH = crop.bottomRight.y - crop.topLeft.y;
  const scale =
    assetDims && assetDims.width > 0 && assetDims.height > 0
      ? Math.max(
          1e-6,
          Math.min(assetDims.width * cropW, assetDims.height * cropH) /
            Math.max(1e-6, Math.min(assetDims.width, assetDims.height)),
        )
      : Math.max(1e-6, Math.min(cropW, cropH));
  return strokes.map((stroke) => ({
    ...stroke,
    sizeNormalized: stroke.sizeNormalized * scale,
    points: stroke.points.map((pt) => mapDisplayPointToAsset(pt, crop)),
  }));
}

/**
 * Pads an object bbox by ~12% horizontally/top and ~18% downward so Nano Banana 3
 * masked inpainting has room to reconstruct contact shadows and edge transitions.
 */
export function padObjectBboxForShadow(bbox: RecognizePointBbox): NormalizedBox {
  const padX = Math.max(0.015, bbox.width * 0.12);
  const padTop = Math.max(0.015, bbox.height * 0.12);
  const padBottom = Math.max(0.025, bbox.height * 0.18);
  return clampBox(
    bbox.x - padX,
    bbox.y - padTop,
    bbox.x + bbox.width + padX,
    bbox.y + bbox.height + padBottom,
  );
}

/** Pads a text bbox slightly so NB3 can cleanly replace glyphs and anti-aliased edges. */
export function padTextBbox(bbox: LayerBoundingBox): NormalizedBox {
  const padX = Math.max(0.015, bbox.w * 0.08);
  const padY = Math.max(0.015, bbox.h * 0.16);
  return clampBox(bbox.x - padX, bbox.y - padY, bbox.x + bbox.w + padX, bbox.y + bbox.h + padY);
}

/** Converts a normalized area box (`{ x, y, w, h }`) to `RecognizePointBbox`. */
export function toRecognizePointBbox(box: NormalizedBox): RecognizePointBbox {
  return {
    x: clampUnit(box.x),
    y: clampUnit(box.y),
    width: clampUnit(box.w),
    height: clampUnit(box.h),
  };
}

export function normalizeHexColor(input: string): string | null {
  const trimmed = input.trim();
  const match = /^#?([0-9a-fA-F]{6})$/.exec(trimmed);
  if (!match) return null;
  return `#${match[1].toUpperCase()}`;
}

/**
 * Resolves a canonical English subject label for NB3 prompts.
 * Never injects empty or untranslated non-Latin fallback text into model prompts.
 */
export function resolvePromptObjectLabel(objectLabel?: string | null): string {
  const trimmed = objectLabel?.trim() ?? "";
  if (!trimmed || !/[A-Za-z]/.test(trimmed)) {
    return FALLBACK_OBJECT_PROMPT_LABEL;
  }
  return trimmed;
}

export function buildObjectRecolorPrompt(
  objectLabel: string | null | undefined,
  hexColor: string,
): string {
  const safeLabel = resolvePromptObjectLabel(objectLabel);
  return `Recolor only ${safeLabel} to exact color ${hexColor} while preserving original material, lighting, highlights, reflections, shadows, and texture unchanged.`;
}

export function buildObjectExtractPrompt(
  objectLabel?: string | null,
  bbox?: RecognizePointBbox,
): string {
  const safeLabel = resolvePromptObjectLabel(objectLabel);
  if (bbox) {
    const left = clampUnit(bbox.x).toFixed(3);
    const top = clampUnit(bbox.y).toFixed(3);
    const right = clampUnit(bbox.x + bbox.width).toFixed(3);
    const bottom = clampUnit(bbox.y + bbox.height).toFixed(3);
    return `Isolate and extract only ${safeLabel} inside normalized bounding box [${left}, ${top}, ${right}, ${bottom}] of the first reference image (shown close-up in the second reference image when provided) with its exact appearance, shape, details, and proportions on a clean transparent background.`;
  }
  return `Isolate and extract only ${safeLabel} from the reference image with its exact appearance, shape, details, and proportions on a clean transparent background.`;
}

export function getEffectiveTextEdits(rows: readonly StudioTextRow[]): TextLineEdit[] {
  return rows.map((row) => ({
    original: row.original,
    replacement: row.deleted ? "" : row.value,
  }));
}

function isRowChanged(row: StudioTextRow): boolean {
  const original = row.original.trim();
  const replacement = row.deleted ? "" : row.value.trim();
  return original !== replacement;
}

/**
 * Returns true when every modified/deleted text row has a valid spatial bbox and
 * no unlocated brand-new text lines were added — allowing pixel-preserving NB3 masked inpaint.
 */
export function canUseMaskedTextEdit(rows: readonly StudioTextRow[]): boolean {
  const changed = rows.filter(isRowChanged);
  if (changed.length === 0) return false;
  return changed.every(
    (row) =>
      row.original.trim().length > 0 &&
      Boolean(row.bbox) &&
      (row.bbox?.w ?? 0) > 0 &&
      (row.bbox?.h ?? 0) > 0,
  );
}

export function collectChangedTextBboxes(rows: readonly StudioTextRow[]): NormalizedBox[] {
  return rows
    .filter(isRowChanged)
    .map((row) => row.bbox)
    .filter((bbox): bbox is LayerBoundingBox => Boolean(bbox && bbox.w > 0 && bbox.h > 0))
    .map(padTextBbox);
}

export function hasPaintedMaskStrokes(strokes: readonly StudioMaskStroke[]): boolean {
  return strokes.some((stroke) => stroke.mode === "paint" && stroke.points.length > 0);
}

/** Resolves the theme destructive CSS token for canvas preview strokes (no hardcoded RGBA). */
export function resolveMaskPreviewColor(): string {
  if (typeof document !== "undefined" && typeof getComputedStyle === "function") {
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--destructive").trim();
    if (raw) return `hsl(${raw} / 0.52)`;
  }
  return "hsl(var(--destructive) / 0.52)";
}

export function drawBoxesOnMaskContext(
  ctx: Pick<CanvasRenderingContext2D, "fillStyle" | "fillRect">,
  boxes: readonly NormalizedBox[],
  width: number,
  height: number,
): void {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  for (const box of boxes) {
    const x = Math.max(0, Math.floor(box.x * width));
    const y = Math.max(0, Math.floor(box.y * height));
    const w = Math.max(1, Math.ceil(box.w * width));
    const h = Math.max(1, Math.ceil(box.h * height));
    ctx.fillRect(x, y, Math.min(width - x, w), Math.min(height - y, h));
  }
}

export function renderMaskStrokesToContext(
  ctx: Pick<
    CanvasRenderingContext2D,
    | "clearRect"
    | "fillRect"
    | "beginPath"
    | "moveTo"
    | "lineTo"
    | "stroke"
    | "arc"
    | "fill"
    | "save"
    | "restore"
    | "fillStyle"
    | "strokeStyle"
    | "lineWidth"
    | "lineCap"
    | "lineJoin"
    | "globalCompositeOperation"
  >,
  strokes: readonly StudioMaskStroke[],
  width: number,
  height: number,
  mode: "preview" | "export",
  previewColor?: string,
): void {
  if (width <= 0 || height <= 0) return;
  const minDim = Math.max(1, Math.min(width, height));
  const resolvedPreviewColor =
    mode === "preview" ? (previewColor ?? resolveMaskPreviewColor()) : "";

  ctx.save();
  if (mode === "export") {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    const lineWidth = Math.max(1, stroke.sizeNormalized * minDim);
    ctx.lineWidth = lineWidth;

    if (mode === "preview") {
      if (stroke.mode === "erase") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "#000000";
        ctx.fillStyle = "#000000";
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = resolvedPreviewColor;
        ctx.fillStyle = resolvedPreviewColor;
      }
    } else {
      ctx.globalCompositeOperation = "source-over";
      const color = stroke.mode === "erase" ? "#000000" : "#ffffff";
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
    }

    if (stroke.points.length === 1) {
      const p = stroke.points[0];
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x * width, stroke.points[0].y * height);
    for (let i = 1; i < stroke.points.length; i += 1) {
      ctx.lineTo(stroke.points[i].x * width, stroke.points[i].y * height);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function canvasToPngBlob(canvas: HTMLCanvasElement, encodeError?: string): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error(encodeError ?? "Failed to encode mask PNG")),
      "image/png",
    );
  });
}

export async function renderBoxesToMaskPngBlob(
  boxes: readonly NormalizedBox[],
  naturalWidth: number,
  naturalHeight: number,
  errorMessages?: MaskRenderErrorMessages,
): Promise<Blob> {
  const { width, height } = getExportMaskCanvasDimensions(naturalWidth, naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error(errorMessages?.contextFailed ?? "Failed to acquire 2D canvas context for mask");
  }
  drawBoxesOnMaskContext(ctx, boxes, width, height);
  return canvasToPngBlob(canvas, errorMessages?.encodeFailed);
}

/** Renders unioned text region boxes into a clamped white-on-black PNG mask Blob. */
export async function renderTextRegionsMaskToPngBlob(
  boxes: readonly NormalizedBox[],
  naturalWidth: number,
  naturalHeight: number,
  errorMessages?: MaskRenderErrorMessages,
): Promise<Blob> {
  return renderBoxesToMaskPngBlob(boxes, naturalWidth, naturalHeight, errorMessages);
}

/** Pads an object bbox for contact shadows and renders a clamped white-on-black PNG mask File. */
export async function padAndRenderBboxMaskToPngFile(
  bbox: RecognizePointBbox,
  naturalWidth: number,
  naturalHeight: number,
  errorMessages?: MaskRenderErrorMessages,
): Promise<File> {
  const padded = padObjectBboxForShadow(bbox);
  const blob = await renderBoxesToMaskPngBlob([padded], naturalWidth, naturalHeight, errorMessages);
  return new File([blob], "object-mask.png", { type: "image/png" });
}

/**
 * Renders normalized brush strokes to an opaque white-on-black PNG Blob clamped to <= 4.19MP.
 * Returns null if no white mask pixels remain.
 */
export async function renderMaskStrokesToPngBlob(
  strokes: readonly StudioMaskStroke[],
  naturalWidth: number,
  naturalHeight: number,
  errorMessages?: MaskRenderErrorMessages,
): Promise<Blob | null> {
  if (!hasPaintedMaskStrokes(strokes)) return null;
  const { width, height } = getExportMaskCanvasDimensions(naturalWidth, naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error(errorMessages?.contextFailed ?? "Failed to acquire 2D canvas context for mask");
  }

  renderMaskStrokesToContext(ctx, strokes, width, height, "export");

  const data = ctx.getImageData(0, 0, width, height).data;
  let hasWhite = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 127) {
      hasWhite = true;
      break;
    }
  }
  if (!hasWhite) return null;

  return canvasToPngBlob(canvas, errorMessages?.encodeFailed);
}

/** Renders a tight padded reference crop of a full-asset bbox as a PNG File for NB3 object extraction. */
export async function renderObjectCropReferenceFile(
  imageUrl: string,
  bbox: RecognizePointBbox,
): Promise<File | null> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = loadCdnImage(imageUrl);
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to load image for object crop"));
    });
    if (!img.naturalWidth || !img.naturalHeight) return null;
    const padX = Math.max(0.015, bbox.width * 0.08);
    const padY = Math.max(0.015, bbox.height * 0.08);
    const box = clampBox(
      bbox.x - padX,
      bbox.y - padY,
      bbox.x + bbox.width + padX,
      bbox.y + bbox.height + padY,
    );
    const sx = Math.max(0, Math.floor(box.x * img.naturalWidth));
    const sy = Math.max(0, Math.floor(box.y * img.naturalHeight));
    const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.ceil(box.w * img.naturalWidth)));
    const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.ceil(box.h * img.naturalHeight)));
    const scale = Math.min(1, 1024 / Math.max(sw, sh));
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));

    const canvas = document.createElement("canvas");
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
    const blob = await canvasToPngBlob(canvas);
    return new File([blob], "object-crop-reference.png", { type: "image/png" });
  } catch {
    return null;
  }
}

/** Positions an anchored floating pill beside an object bbox, clamped to the editing viewport. */
export function computeAnchoredPillPosition(
  bbox: RecognizePointBbox,
  screenBounds: { x: number; y: number; w: number; h: number },
  viewport: { x: number; y: number; w: number; h: number },
  pillSize: { width: number; height: number },
): { left: number; top: number } {
  const boxCenterX = screenBounds.x + (bbox.x + bbox.width / 2) * screenBounds.w;
  const boxBottomY = screenBounds.y + (bbox.y + bbox.height) * screenBounds.h;
  const boxTopY = screenBounds.y + bbox.y * screenBounds.h;
  const edge = 12;
  const gap = 12;

  const minLeft = viewport.x + edge;
  const maxLeft = Math.max(minLeft, viewport.x + viewport.w - edge - pillSize.width);
  const left = Math.max(minLeft, Math.min(boxCenterX - pillSize.width / 2, maxLeft));

  const belowTop = boxBottomY + gap;
  const maxTop = Math.max(viewport.y + 64, viewport.y + viewport.h - edge - pillSize.height);
  const top =
    belowTop <= maxTop ? belowTop : Math.max(viewport.y + 64, boxTopY - gap - pillSize.height);

  return { left, top };
}
