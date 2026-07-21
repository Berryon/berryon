import { createHash } from "node:crypto";

import type { EditTextLabDimensions, NormalizedPoint } from "@repo/shared";
import sharp from "sharp";

const COORDINATE_PRECISION = 1_000_000;
const MASK_THRESHOLD = 128;
const DIFFERENCE_AMPLIFICATION = 8;

export type EditTextLabMask = {
  png: Buffer;
  sha256: string;
  dimensions: EditTextLabDimensions;
  polygon: NormalizedPoint[];
  paddingPixels: number;
  pixels: Buffer;
};

export type EditTextLabPixelMetrics = {
  outsideMaskChangedPixelCount: number;
  outsideMaskChangedPercentage: number;
};

export type EditTextLabCompositeResult = {
  protectedPng: Buffer;
  differencePng: Buffer;
  protectedRgba: Buffer;
  pixelMetrics: EditTextLabPixelMetrics;
};

export class EditTextLabOutputSizeError extends Error {
  constructor() {
    super("Provider output dimensions must exactly match the source image");
    this.name = "EditTextLabOutputSizeError";
  }
}

export function thresholdMaskValue(value: number): 0 | 255 {
  return value < MASK_THRESHOLD ? 0 : 255;
}

function roundCoordinate(value: number): number {
  return Math.round(value * COORDINATE_PRECISION) / COORDINATE_PRECISION;
}

function validateAndRoundPolygon(polygon: readonly NormalizedPoint[]): NormalizedPoint[] {
  if (polygon.length < 3 || polygon.length > 4) {
    throw new Error("Edit Text Lab region must have three or four points");
  }
  const rounded = polygon.map((point) => {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      throw new Error("Edit Text Lab region coordinates must be finite");
    }
    if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) {
      throw new Error("Edit Text Lab region is out of bounds");
    }
    return { x: roundCoordinate(point.x), y: roundCoordinate(point.y) };
  });
  const area = rounded.reduce((sum, point, index) => {
    const next = rounded[(index + 1) % rounded.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0);
  if (Math.abs(area) <= Number.EPSILON * rounded.length) {
    throw new Error("Edit Text Lab region must have non-zero area");
  }
  return rounded;
}

function sourcePoints(polygon: readonly NormalizedPoint[], dimensions: EditTextLabDimensions) {
  return polygon.map((point) => ({
    x: Math.round(point.x * dimensions.width),
    y: Math.round(point.y * dimensions.height),
  }));
}

function svgMask(
  points: Array<{ x: number; y: number }>,
  dimensions: EditTextLabDimensions,
  paddingPixels: number,
): Buffer {
  const joined = points.map((point) => `${point.x},${point.y}`).join(" ");
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${dimensions.width}" height="${dimensions.height}" viewBox="0 0 ${dimensions.width} ${dimensions.height}"><rect width="100%" height="100%" fill="black"/><polygon points="${joined}" fill="white" stroke="white" stroke-width="${paddingPixels * 2}" stroke-linejoin="round"/></svg>`,
  );
}

async function decodeExactMask(mask: EditTextLabMask): Promise<Buffer> {
  const { data, info } = await sharp(mask.png).removeAlpha().toColourspace("b-w").raw().toBuffer({
    resolveWithObject: true,
  });
  if (
    info.width !== mask.dimensions.width ||
    info.height !== mask.dimensions.height ||
    info.channels !== 1
  ) {
    throw new Error("Edit Text Lab mask does not match its encoded dimensions");
  }
  return data;
}

export async function createEditTextLabMask({
  dimensions,
  polygon,
}: {
  dimensions: EditTextLabDimensions;
  polygon: readonly NormalizedPoint[];
}): Promise<EditTextLabMask> {
  const roundedPolygon = validateAndRoundPolygon(polygon);
  const points = sourcePoints(roundedPolygon, dimensions);
  const ys = points.map((point) => point.y);
  const regionHeight = Math.max(...ys) - Math.min(...ys);
  if (regionHeight <= 0) throw new Error("Edit Text Lab region must have non-zero source height");
  const paddingPixels = Math.min(48, Math.max(6, Math.round(regionHeight * 0.15)));
  const rasterized = await sharp(svgMask(points, dimensions, paddingPixels))
    .removeAlpha()
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  const thresholded = rasterized.map(thresholdMaskValue);
  const png = await sharp(thresholded, {
    raw: { width: dimensions.width, height: dimensions.height, channels: 1 },
  })
    .toColourspace("b-w")
    .png()
    .toBuffer();
  const mask: EditTextLabMask = {
    png,
    sha256: createHash("sha256").update(png).digest("hex"),
    dimensions,
    polygon: roundedPolygon,
    paddingPixels,
    pixels: Buffer.alloc(0),
  };
  const pixels = await decodeExactMask(mask);
  if (pixels.every((value) => value === 0)) {
    throw new Error("Edit Text Lab region rasterized to an empty mask");
  }
  if (pixels.some((value) => value !== 0 && value !== 255)) {
    throw new Error("Edit Text Lab mask must be binary");
  }
  return { ...mask, pixels };
}

async function decodeRgba(image: Buffer) {
  return sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

export async function assertEditTextLabPixelGuard({
  source,
  outputRgba,
  mask,
}: {
  source: Buffer;
  outputRgba: Buffer;
  mask: EditTextLabMask;
}): Promise<EditTextLabPixelMetrics> {
  const { data: sourceRgba, info } = await decodeRgba(source);
  if (info.width !== mask.dimensions.width || info.height !== mask.dimensions.height) {
    throw new EditTextLabOutputSizeError();
  }
  if (outputRgba.length !== sourceRgba.length) throw new EditTextLabOutputSizeError();
  const maskPixels = await decodeExactMask(mask);
  let protectedPixelCount = 0;
  let changedPixelCount = 0;
  for (let pixel = 0; pixel < maskPixels.length; pixel += 1) {
    if (maskPixels[pixel] >= MASK_THRESHOLD) continue;
    protectedPixelCount += 1;
    const offset = pixel * 4;
    if (!sourceRgba.subarray(offset, offset + 4).equals(outputRgba.subarray(offset, offset + 4))) {
      changedPixelCount += 1;
    }
  }
  return {
    outsideMaskChangedPixelCount: changedPixelCount,
    outsideMaskChangedPercentage:
      protectedPixelCount === 0 ? 0 : (changedPixelCount / protectedPixelCount) * 100,
  };
}

export async function compositeEditTextLabImage({
  source,
  provider,
  mask,
}: {
  source: Buffer;
  provider: Buffer;
  mask: EditTextLabMask;
}): Promise<EditTextLabCompositeResult> {
  const [{ data: sourceRgba, info: sourceInfo }, { data: providerRgba, info: providerInfo }] =
    await Promise.all([decodeRgba(source), decodeRgba(provider)]);
  if (
    sourceInfo.width !== mask.dimensions.width ||
    sourceInfo.height !== mask.dimensions.height ||
    providerInfo.width !== sourceInfo.width ||
    providerInfo.height !== sourceInfo.height
  ) {
    throw new EditTextLabOutputSizeError();
  }
  const maskPixels = await decodeExactMask(mask);
  const protectedRgba = Buffer.from(sourceRgba);
  const differenceRgba = Buffer.alloc(sourceRgba.length);
  for (let pixel = 0; pixel < maskPixels.length; pixel += 1) {
    if (maskPixels[pixel] < MASK_THRESHOLD) continue;
    const offset = pixel * 4;
    providerRgba.copy(protectedRgba, offset, offset, offset + 4);
    const changed = !sourceRgba
      .subarray(offset, offset + 4)
      .equals(providerRgba.subarray(offset, offset + 4));
    if (changed) {
      const magnitude = Math.max(
        Math.abs(providerRgba[offset] - sourceRgba[offset]),
        Math.abs(providerRgba[offset + 1] - sourceRgba[offset + 1]),
        Math.abs(providerRgba[offset + 2] - sourceRgba[offset + 2]),
        Math.abs(providerRgba[offset + 3] - sourceRgba[offset + 3]),
      );
      const amplifiedMagnitude = Math.min(255, magnitude * DIFFERENCE_AMPLIFICATION);
      differenceRgba[offset] = amplifiedMagnitude;
      differenceRgba[offset + 1] = amplifiedMagnitude;
      differenceRgba[offset + 2] = amplifiedMagnitude;
      differenceRgba[offset + 3] = 255;
    }
  }
  const [protectedPng, differencePng, pixelMetrics] = await Promise.all([
    sharp(protectedRgba, {
      raw: { width: sourceInfo.width, height: sourceInfo.height, channels: 4 },
    })
      .png()
      .toBuffer(),
    sharp(differenceRgba, {
      raw: { width: sourceInfo.width, height: sourceInfo.height, channels: 4 },
    })
      .png()
      .toBuffer(),
    assertEditTextLabPixelGuard({ source, outputRgba: protectedRgba, mask }),
  ]);
  return { protectedPng, differencePng, protectedRgba, pixelMetrics };
}
