import { i18n } from "@/i18n";
import { api } from "@/lib/api";
import { loadCdnImage } from "@/lib/cdn-image";
import { exportImageCrop } from "@/lib/image-crop-handler";
import type { NormalizedCropRect } from "@/lib/image-crop-utils";
import {
  NODE_FLOW_IMAGE_EDIT_MAX_SIZE,
  NODE_FLOW_IMAGE_EDIT_MIN_SIZE,
  type NodeFlowImageDerivative,
  type NodeFlowImageEditSize,
  type NodeFlowImageEditSource,
} from "@/lib/node-flow-image-edit-types";
import {
  type NodeFlowImageGridSize,
  type NodeFlowImageGridTile,
  planNodeFlowImageGridTiles,
} from "@/lib/node-flow-image-grid";
import { uploadErrorMessage } from "@/lib/upload-error-message";

/**
 * Local image derivatives for /flows image nodes (IM04 subset / IM06 / IM14).
 * Everything here runs in the browser: crop/resize are drawn locally, uploaded as normal
 * library assets, and never submit a generation task or spend credits.
 */

export type NodeFlowImageDerivativeKind = "crop" | "resize" | "split";

export interface NodeFlowUploadedDerivative {
  id: string;
  url: string;
  width: number;
  height: number;
}

const DERIVATIVE_MIME_TYPE = "image/png";
const FILE_NAME_STEM_MAX_LENGTH = 80;
const FILE_NAME_STEM_FALLBACK = "image";
const INSERT_FAILED_KEY = "nodeFlow:imageTools.insertFailed";
const RESIZE_FAILED_KEY = "nodeFlow:imageTools.resizeFailed";
const SPLIT_FAILED_KEY = "nodeFlow:imageTools.splitFailed";

const DERIVATIVE_RESULT_TITLE_KEYS: Record<NodeFlowImageDerivativeKind, string> = {
  crop: "nodeFlow:imageTools.cropResultTitle",
  resize: "nodeFlow:imageTools.resizeResultTitle",
  split: "nodeFlow:imageTools.splitResultTitle",
};

function clampDerivativeDimension(value: number): number {
  if (!Number.isFinite(value)) return NODE_FLOW_IMAGE_EDIT_MIN_SIZE;
  return Math.min(
    NODE_FLOW_IMAGE_EDIT_MAX_SIZE,
    Math.max(NODE_FLOW_IMAGE_EDIT_MIN_SIZE, Math.round(value)),
  );
}

/** Whole-pixel size inside the frozen 16–16384 contract range. */
export function normalizeNodeFlowDerivativeSize(
  size: NodeFlowImageEditSize,
): NodeFlowImageEditSize {
  return {
    width: clampDerivativeDimension(size.width),
    height: clampDerivativeDimension(size.height),
  };
}

function waitForImage(img: HTMLImageElement, fallbackKey: string): Promise<HTMLImageElement> {
  if (img.complete && img.naturalWidth > 0) return Promise.resolve(img);
  return new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(i18n.t(fallbackKey)));
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, fallbackKey: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error(i18n.t(fallbackKey)));
        return;
      }
      resolve(blob);
    }, type);
  });
}

function sanitizeFileStem(input: string): string {
  const cleaned = input
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  // Slice by code point so a long multi-byte title cannot end in a broken surrogate.
  const stem = Array.from(cleaned).slice(0, FILE_NAME_STEM_MAX_LENGTH).join("").replace(/-+$/g, "");
  return stem || FILE_NAME_STEM_FALLBACK;
}

/** Deterministic, filesystem-safe PNG name derived from the source node title. */
export function nodeFlowImageDerivativeFileName(
  source: NodeFlowImageEditSource,
  kind: NodeFlowImageDerivativeKind,
  size: NodeFlowImageEditSize,
): string {
  const stem = sanitizeFileStem(source.title || source.nodeId);
  return `${stem}-${kind}-${size.width}x${size.height}.png`;
}

/** Result-node title, keeping the source title when present. */
export function nodeFlowImageDerivativeTitle(
  source: NodeFlowImageEditSource,
  kind: NodeFlowImageDerivativeKind,
): string {
  const label = i18n.t(DERIVATIVE_RESULT_TITLE_KEYS[kind]);
  const title = source.title.trim();
  return title ? `${title} · ${label}` : label;
}

/**
 * Deterministic PNG name for one split tile: one-based row/column in the tile grid so the
 * filesystem order matches the visual order.
 */
export function nodeFlowImageGridTileFileName(
  source: NodeFlowImageEditSource,
  grid: NodeFlowImageGridSize,
  tile: NodeFlowImageGridTile,
): string {
  const stem = sanitizeFileStem(source.title || source.nodeId);
  return `${stem}-split-${grid}x${grid}-r${tile.row + 1}c${tile.column + 1}.png`;
}

/** Per-tile result-node title: source title (when present), split label and one-based position. */
export function nodeFlowImageGridTileTitle(
  source: NodeFlowImageEditSource,
  _grid: NodeFlowImageGridSize,
  tile: NodeFlowImageGridTile,
): string {
  const label = i18n.t(DERIVATIVE_RESULT_TITLE_KEYS.split);
  const position = `${tile.row + 1}-${tile.column + 1}`;
  const title = source.title.trim();
  return title ? `${title} · ${label} ${position}` : `${label} ${position}`;
}

export async function exportNodeFlowImageCrop(
  source: NodeFlowImageEditSource,
  rect: NormalizedCropRect,
): Promise<NodeFlowImageDerivative> {
  const cropped = await exportImageCrop({
    src: source.url,
    crop: rect,
    // The source pixel size is the dialog's frozen frame contract.
    shape: { width: source.width, height: source.height },
  });
  return { blob: cropped.blob, width: cropped.width, height: cropped.height };
}

export async function exportNodeFlowImageResize(
  source: NodeFlowImageEditSource,
  size: NodeFlowImageEditSize,
): Promise<NodeFlowImageDerivative> {
  const target = normalizeNodeFlowDerivativeSize(size);
  const image = await waitForImage(loadCdnImage(source.url), RESIZE_FAILED_KEY);
  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error(i18n.t(RESIZE_FAILED_KEY));
  context.drawImage(image, 0, 0, target.width, target.height);
  const blob = await canvasToBlob(canvas, DERIVATIVE_MIME_TYPE, RESIZE_FAILED_KEY);
  return { blob, ...target };
}

async function renderImageRegion(
  image: HTMLImageElement,
  region: { x: number; y: number; width: number; height: number },
  fallbackKey: string,
): Promise<NodeFlowImageDerivative> {
  const canvas = document.createElement("canvas");
  canvas.width = region.width;
  canvas.height = region.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error(i18n.t(fallbackKey));
  context.drawImage(
    image,
    region.x,
    region.y,
    region.width,
    region.height,
    0,
    0,
    region.width,
    region.height,
  );
  const blob = await canvasToBlob(canvas, DERIVATIVE_MIME_TYPE, fallbackKey);
  return { blob, width: region.width, height: region.height };
}

/**
 * Split the source image into `grid × grid` tiles locally.
 *
 * The plan is validated before the image is loaded, so an `imageTooSmall` error reaches the UI
 * without a network/canvas round-trip. Tiles are then planned against the decoded natural size (not
 * the node's media metadata), so legacy or drifted dimensions cannot silently slice the wrong area.
 * Tiles are drawn sequentially to bound canvas memory and returned in row-major order.
 */
export async function exportNodeFlowImageGridTiles(
  source: NodeFlowImageEditSource,
  grid: NodeFlowImageGridSize,
): Promise<{ derivative: NodeFlowImageDerivative; tile: NodeFlowImageGridTile }[]> {
  planNodeFlowImageGridTiles({ width: source.width, height: source.height }, grid);
  const image = await waitForImage(loadCdnImage(source.url), SPLIT_FAILED_KEY);
  const natural = { width: image.naturalWidth, height: image.naturalHeight };
  if (!(natural.width > 0) || !(natural.height > 0)) throw new Error(i18n.t(SPLIT_FAILED_KEY));
  const plan = planNodeFlowImageGridTiles(natural, grid);
  const results: { derivative: NodeFlowImageDerivative; tile: NodeFlowImageGridTile }[] = [];
  for (const tile of plan.tiles) {
    const derivative = await renderImageRegion(
      image,
      {
        x: tile.sourceX,
        y: tile.sourceY,
        width: tile.sourceWidth,
        height: tile.sourceHeight,
      },
      SPLIT_FAILED_KEY,
    );
    results.push({ derivative, tile });
  }
  return results;
}

/**
 * Upload a locally produced derivative through the existing assets presign flow:
 * presign → R2 PUT → confirm. The confirmed asset is what the new node references.
 */
export async function uploadNodeFlowImageDerivative(
  derivative: NodeFlowImageDerivative,
  fileName: string,
): Promise<NodeFlowUploadedDerivative> {
  const contentType = DERIVATIVE_MIME_TYPE;
  const fileSize = derivative.blob.size;

  const presignResponse = await api.api.assets.presign.$post({
    json: { contentType, fileSize, filename: fileName },
  });
  const presignJson = await presignResponse.json();
  if (!presignJson.success) {
    throw new Error(uploadErrorMessage(presignJson.error, INSERT_FAILED_KEY));
  }
  const { uploadUrl, key } = presignJson.data;

  const uploadResponse = await fetch(uploadUrl, {
    method: "PUT",
    body: derivative.blob,
    headers: { "Content-Type": contentType },
  });
  if (!uploadResponse.ok) throw new Error(i18n.t(INSERT_FAILED_KEY));

  const confirmResponse = await api.api.assets.presign.confirm.$post({
    json: {
      key,
      filename: fileName,
      contentType,
      fileSize,
      width: derivative.width,
      height: derivative.height,
    },
  });
  const confirmJson = await confirmResponse.json();
  if (!confirmJson.success) {
    throw new Error(uploadErrorMessage(confirmJson.error, INSERT_FAILED_KEY));
  }
  const url = confirmJson.data.r2Url;
  if (!url) throw new Error(i18n.t(INSERT_FAILED_KEY));

  return {
    id: confirmJson.data.id,
    url,
    width: derivative.width,
    height: derivative.height,
  };
}
