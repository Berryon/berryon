import { fal } from "@fal-ai/client";
import type { EditTextLabDimensions, OcrRegion } from "@repo/shared";

import { ensureFalInitialized } from "../fal-ai";

const FLORENCE_OCR_ENDPOINT = "fal-ai/florence-2-large/ocr-with-region";
const NORMALIZED_PRECISION = 1_000_000;
const BOUNDARY_EPSILON = 1e-6;

type FlorenceQuadBox = {
  x: unknown;
  y: unknown;
  w: unknown;
  h: unknown;
  label: unknown;
};

type SubscribeResult = {
  data: unknown;
  requestId?: string;
};

type Subscribe = (
  endpoint: string,
  options: { input: { image_url: string } },
) => Promise<SubscribeResult>;

export type EditTextLabOcrDependencies = {
  subscribe?: Subscribe;
  clock?: () => number;
  initialize?: () => void;
};

export type EditTextLabOcrResult = {
  regions: OcrRegion[];
  providerRequestId: string | null;
  durationMs: number;
};

function defaultSubscribe(endpoint: string, options: { input: { image_url: string } }) {
  return fal.subscribe(endpoint as never, options as never) as Promise<SubscribeResult>;
}

function roundCoordinate(value: number): number {
  const rounded = Math.round(value * NORMALIZED_PRECISION) / NORMALIZED_PRECISION;
  if (rounded < 0 && rounded >= -BOUNDARY_EPSILON) return 0;
  if (rounded > 1 && rounded <= 1 + BOUNDARY_EPSILON) return 1;
  return rounded;
}

function sourceCoordinate(value: unknown, limit: number, name: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Florence OCR box ${name} must be a finite number`);
  }
  if (value < -BOUNDARY_EPSILON || value > limit + BOUNDARY_EPSILON) {
    throw new Error(`Florence OCR box ${name} is out of bounds`);
  }
  return Math.min(limit, Math.max(0, value));
}

function fitNormalizedSize(size: number, start: number, name: string): number {
  const rounded = roundCoordinate(size);
  const maximum = 1 - start;
  if (rounded <= maximum) return rounded;
  if (rounded - maximum > BOUNDARY_EPSILON) {
    throw new Error(`Florence OCR box ${name} exceeds normalized bounds`);
  }
  return maximum;
}

function normalizeBox(
  box: FlorenceQuadBox,
  dimensions: EditTextLabDimensions,
  index: number,
  text: string,
): OcrRegion {
  const x = sourceCoordinate(box.x, dimensions.width, "x");
  const y = sourceCoordinate(box.y, dimensions.height, "y");
  const width = sourceCoordinate(box.w, dimensions.width, "w");
  const height = sourceCoordinate(box.h, dimensions.height, "h");
  if (width <= 0 || height <= 0) {
    throw new Error(`Florence OCR box ${index} must have positive area`);
  }
  if (x + width > dimensions.width + BOUNDARY_EPSILON) {
    throw new Error(`Florence OCR box ${index} exceeds the horizontal bounds`);
  }
  if (y + height > dimensions.height + BOUNDARY_EPSILON) {
    throw new Error(`Florence OCR box ${index} exceeds the vertical bounds`);
  }
  const right = Math.min(dimensions.width, x + width);
  const bottom = Math.min(dimensions.height, y + height);
  const normalizedX = roundCoordinate(x / dimensions.width);
  const normalizedY = roundCoordinate(y / dimensions.height);
  const normalizedRight = roundCoordinate(right / dimensions.width);
  const normalizedBottom = roundCoordinate(bottom / dimensions.height);
  const normalizedWidth = fitNormalizedSize(width / dimensions.width, normalizedX, "width");
  const normalizedHeight = fitNormalizedSize(height / dimensions.height, normalizedY, "height");
  if (
    normalizedWidth <= 0 ||
    normalizedHeight <= 0 ||
    normalizedRight <= normalizedX ||
    normalizedBottom <= normalizedY
  ) {
    throw new Error(`Florence OCR box ${index} rounds to zero area`);
  }

  return {
    id: `ocr-${index}`,
    providerIndex: index,
    text,
    confidence: null,
    polygon: [
      { x: normalizedX, y: normalizedY },
      { x: normalizedRight, y: normalizedY },
      {
        x: normalizedRight,
        y: normalizedBottom,
      },
      { x: normalizedX, y: normalizedBottom },
    ],
    bbox: {
      x: normalizedX,
      y: normalizedY,
      width: normalizedWidth,
      height: normalizedHeight,
    },
  };
}

function getQuadBoxes(data: unknown): FlorenceQuadBox[] {
  if (typeof data !== "object" || data === null) {
    throw new Error("Florence OCR response is malformed");
  }
  const results = (data as { results?: unknown }).results;
  if (typeof results !== "object" || results === null) {
    throw new Error("Florence OCR response is missing results");
  }
  const quadBoxes = (results as { quad_boxes?: unknown }).quad_boxes;
  if (!Array.isArray(quadBoxes)) {
    throw new Error("Florence OCR response is missing quad_boxes");
  }
  return quadBoxes as FlorenceQuadBox[];
}

function normalizeLabel(label: unknown, index: number): string {
  if (typeof label !== "string") {
    throw new Error(`Florence OCR box ${index} label must be a string`);
  }
  return label.normalize("NFC").replace(/^(?:<\/s>)+/u, "");
}

export async function recognizeEditTextLabImage(
  imageUrl: string,
  dimensions: EditTextLabDimensions,
  dependencies: EditTextLabOcrDependencies = {},
): Promise<EditTextLabOcrResult> {
  const subscribe = dependencies.subscribe ?? defaultSubscribe;
  const clock = dependencies.clock ?? Date.now;
  if (!dependencies.subscribe) {
    (dependencies.initialize ?? ensureFalInitialized)();
  }
  const startedAt = clock();
  const response = await subscribe(FLORENCE_OCR_ENDPOINT, { input: { image_url: imageUrl } });
  const regions: OcrRegion[] = [];
  for (const [index, box] of getQuadBoxes(response.data).entries()) {
    const text = normalizeLabel(box.label, index);
    if (text.trim().length === 0) continue;
    regions.push(normalizeBox(box, dimensions, index, text));
  }

  return {
    regions,
    providerRequestId: response.requestId ?? null,
    durationMs: Math.max(0, Math.round(clock() - startedAt)),
  };
}

export { FLORENCE_OCR_ENDPOINT };
