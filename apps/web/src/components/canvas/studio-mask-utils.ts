import type { LayerBoundingBox, RecognizePointBbox, TextLineEdit } from "@repo/shared";
import type { NormalizedPoint } from "./annotation-edit-types";

export type StudioTab = "object" | "mask" | "annotate" | "text";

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

export function buildObjectRecolorPrompt(objectLabel: string, hexColor: string): string {
  const safeLabel = objectLabel.trim() || "selected object";
  return `Recolor only the selected ${safeLabel} to exact color ${hexColor} while preserving original material, lighting, highlights, reflections, shadows, and texture unchanged.`;
}

export function buildObjectExtractPrompt(objectLabel: string): string {
  const safeLabel = objectLabel.trim() || "selected subject";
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
): void {
  if (width <= 0 || height <= 0) return;
  const minDim = Math.max(1, Math.min(width, height));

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
        ctx.strokeStyle = "rgba(0, 0, 0, 1)";
        ctx.fillStyle = "rgba(0, 0, 0, 1)";
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = "rgba(244, 63, 94, 0.52)";
        ctx.fillStyle = "rgba(244, 63, 94, 0.52)";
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

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Failed to encode mask PNG"))),
      "image/png",
    );
  });
}

export async function renderBoxesToMaskPngBlob(
  boxes: readonly NormalizedBox[],
  naturalWidth: number,
  naturalHeight: number,
): Promise<Blob> {
  const width = Math.max(1, Math.round(naturalWidth));
  const height = Math.max(1, Math.round(naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Failed to acquire 2D canvas context for mask");
  drawBoxesOnMaskContext(ctx, boxes, width, height);
  return canvasToPngBlob(canvas);
}

/**
 * Pads an object bbox for contact shadows and renders a white-on-black PNG mask File
 * scaled to the source image's natural dimensions.
 */
export async function padAndRenderBboxMaskToPngFile(
  bbox: RecognizePointBbox,
  naturalWidth: number,
  naturalHeight: number,
): Promise<File> {
  const padded = padObjectBboxForShadow(bbox);
  const blob = await renderBoxesToMaskPngBlob([padded], naturalWidth, naturalHeight);
  return new File([blob], "object-mask.png", { type: "image/png" });
}

/**
 * Renders normalized brush strokes to an opaque white-on-black PNG Blob at full natural dimensions.
 * Returns null if no white mask pixels remain.
 */
export async function renderMaskStrokesToPngBlob(
  strokes: readonly StudioMaskStroke[],
  naturalWidth: number,
  naturalHeight: number,
): Promise<Blob | null> {
  if (!hasPaintedMaskStrokes(strokes)) return null;
  const width = Math.max(1, Math.round(naturalWidth));
  const height = Math.max(1, Math.round(naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Failed to acquire 2D canvas context for mask");

  renderMaskStrokesToContext(ctx, strokes, width, height, "export");

  // Verify at least one white pixel remains (e.g., user didn't erase everything).
  const data = ctx.getImageData(0, 0, width, height).data;
  let hasWhite = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 127) {
      hasWhite = true;
      break;
    }
  }
  if (!hasWhite) return null;

  return canvasToPngBlob(canvas);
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
