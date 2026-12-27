import {
  clampNanoBanana3InpaintDimensions,
  isValidNanoBanana3MaskAspectRatio,
  NANO_BANANA_3_INPAINT_MIN_PIXELS,
} from "@repo/shared";
import sharp, { type Metadata, type OutputInfo } from "sharp";

// A documented 2K long image was 2048×46615, about 95.5 megapixels. Keep headroom
// above that sample and below a container-sized decode.
const LONG_IMAGE_INPUT_PIXELS = 120_000_000;

const imageMimeTypes = {
  gif: "image/gif",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;

function passthroughMimeType(format: string | undefined) {
  return format && format in imageMimeTypes
    ? imageMimeTypes[format as keyof typeof imageMimeTypes]
    : undefined;
}

const JPEG_BYTE_LIMIT_QUALITIES = [90, 82, 72, 60] as const;
const MAX_BYTE_LIMIT_SCALE_PASSES = 3;

export async function prepareImage(
  bytes: Buffer,
  options: {
    format?: "preserve" | "jpeg-or-png";
    resizeMaxDimension?: number;
    maxBytes?: number;
  } = {},
) {
  const image = sharp(bytes, { limitInputPixels: LONG_IMAGE_INPUT_PIXELS, failOn: "warning" });
  const metadata = await image.metadata();
  // Decode every pixel before publishing original bytes; metadata alone accepts truncated files.
  const stats = await image.stats();
  const { width, height } = metadata;
  if (!width || !height) throw new Error("image has no dimensions");
  const sourceFormat = metadata.format;
  const passthroughMime = passthroughMimeType(sourceFormat);
  const canPassthrough =
    sourceFormat === "jpeg" ||
    sourceFormat === "png" ||
    ((sourceFormat === "webp" || sourceFormat === "gif") && options.format !== "jpeg-or-png");
  const needsResize =
    options.resizeMaxDimension !== undefined &&
    Math.max(width, height) > options.resizeMaxDimension;
  const needsByteLimit = options.maxBytes !== undefined && bytes.length > options.maxBytes;
  const needsStandardColorspace =
    options.format === "jpeg-or-png" &&
    ((metadata.space !== undefined && metadata.space !== "srgb") ||
      (metadata.depth !== undefined && metadata.depth !== "uchar"));
  if (
    canPassthrough &&
    passthroughMime !== undefined &&
    !needsResize &&
    !needsByteLimit &&
    !needsStandardColorspace &&
    // Animated GIFs are multi-page; preserve them byte-for-byte instead of
    // collapsing to the first frame.
    (sourceFormat === "gif" || !metadata.pages || metadata.pages === 1) &&
    (!metadata.orientation || metadata.orientation === 1)
  ) {
    return {
      data: bytes,
      info: { width, height, size: bytes.length },
      mimeType: passthroughMime,
    };
  }
  let format: "jpeg" | "png" | "webp" = stats.isOpaque ? "jpeg" : "png";
  // GIF is a passthrough-only format here: converting it would drop frames, so a
  // resize/format request falls back to png instead of re-encoding to GIF.
  if (
    sourceFormat === "jpeg" ||
    sourceFormat === "png" ||
    (sourceFormat === "webp" && options.format !== "jpeg-or-png")
  ) {
    format = sourceFormat;
  }
  // When targeting a strict byte ceiling, opaque PNG/WebP inputs compress much better as JPEG.
  if (options.maxBytes !== undefined && options.format === "jpeg-or-png" && stats.isOpaque) {
    format = "jpeg";
  }

  const encode = async (
    targetMaxDimension: number | undefined,
    quality: number,
    compressionLevel = 6,
  ) => {
    let transformed = sharp(bytes, {
      limitInputPixels: LONG_IMAGE_INPUT_PIXELS,
      failOn: "warning",
    }).rotate();
    if (options.format === "jpeg-or-png") {
      transformed = transformed.toColorspace("srgb");
    }
    if (targetMaxDimension !== undefined) {
      transformed = transformed.resize(targetMaxDimension, targetMaxDimension, {
        fit: "inside",
        withoutEnlargement: true,
      });
    }
    return transformed
      .toFormat(format, { quality, compressionLevel })
      .toBuffer({ resolveWithObject: true });
  };

  let currentMaxDimension = needsResize ? options.resizeMaxDimension : undefined;
  let result = await encode(currentMaxDimension, 90, 6);

  if (options.maxBytes !== undefined && result.info.size > options.maxBytes) {
    if (format === "png") {
      result = await encode(currentMaxDimension, 90, 9);
    }
    if (format === "jpeg") {
      for (const quality of JPEG_BYTE_LIMIT_QUALITIES.slice(1)) {
        result = await encode(currentMaxDimension, quality);
        if (result.info.size <= options.maxBytes) break;
      }
    }
    let scalePass = 0;
    while (result.info.size > options.maxBytes && scalePass < MAX_BYTE_LIMIT_SCALE_PASSES) {
      scalePass += 1;
      const longest = Math.max(result.info.width, result.info.height);
      const nextDimension = Math.max(512, Math.floor(longest * 0.8));
      if (nextDimension >= longest) break;
      currentMaxDimension = nextDimension;
      result = await encode(currentMaxDimension, format === "jpeg" ? 72 : 90, 9);
    }
    if (result.info.size > options.maxBytes) {
      throw new Error("normalized image exceeds requested byte limit");
    }
  }

  return { ...result, mimeType: imageMimeTypes[format] };
}

/** Node-only media transforms shared by API and worker execution. No storage or task state. */
export function normalizeImageToPng(bytes: Buffer, resizeMaxDimension?: number) {
  let image = sharp(bytes, { limitInputPixels: LONG_IMAGE_INPUT_PIXELS }).rotate();
  if (resizeMaxDimension) {
    image = image.resize(resizeMaxDimension, resizeMaxDimension, {
      fit: "inside",
      withoutEnlargement: true,
    });
  }
  return image.png({ compressionLevel: 6 }).toBuffer({ resolveWithObject: true });
}

export async function convertInpaintMask(
  bytes: Buffer,
  { width, height }: { width: number; height: number },
) {
  const mask = sharp(bytes, { limitInputPixels: 100_000_000 });
  const actual = await mask.metadata();
  if (actual.width !== width || actual.height !== height) {
    throw new Error("Inpaint mask dimensions must match the original image");
  }
  // White means edit in the browser; transparent means edit in GPT.
  const alpha = await mask.flatten({ background: "black" }).greyscale().negate().raw().toBuffer();
  if (alpha.every((value) => value === 255)) throw new Error("Inpaint mask selects no pixels");
  return sharp({ create: { width, height, channels: 3, background: "black" } })
    .joinChannel(alpha, { raw: { width, height, channels: 1 } })
    .png({ compressionLevel: 9 })
    .toBuffer({ resolveWithObject: true });
}

// Both executors submit the same 768px, quality-88 JPEG representation for moderation.
export function normalizeForModeration(bytes: Buffer | Uint8Array): Promise<Buffer> {
  return sharp(bytes)
    .resize({ width: 768, height: 768, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();
}

function orientedDimensions(meta: Metadata): { width: number; height: number } {
  if (!meta.width || !meta.height) throw new Error("image has no dimensions");
  if (meta.orientation && meta.orientation >= 5 && meta.orientation <= 8) {
    return { width: meta.height, height: meta.width };
  }
  return { width: meta.width, height: meta.height };
}

/**
 * Prepares the base image for Nano Banana 3 inpainting:
 * validates 1:8..8:1 aspect ratio, EXIF-rotates, converts to sRGB, flattens alpha
 * onto white (NB3 rejects transparent base pixels when `mask_url` is set), and
 * proportionally resizes into [250_000, 4_194_304] without aspect distortion.
 */
export async function prepareNanoBanana3InpaintBase(bytes: Buffer) {
  const source = sharp(bytes, { limitInputPixels: LONG_IMAGE_INPUT_PIXELS, failOn: "warning" });
  const rotated = orientedDimensions(await source.metadata());
  if (!isValidNanoBanana3MaskAspectRatio(rotated.width, rotated.height)) {
    throw new Error("Nano Banana 3 masked editing supports aspect ratios between 1:8 and 8:1");
  }
  const target = clampNanoBanana3InpaintDimensions(rotated.width, rotated.height);

  let pipeline = sharp(bytes, { limitInputPixels: LONG_IMAGE_INPUT_PIXELS, failOn: "warning" })
    .rotate()
    .toColorspace("srgb")
    .flatten({ background: "#ffffff" });

  if (target.width !== rotated.width || target.height !== rotated.height) {
    const isUpscale = rotated.width * rotated.height < NANO_BANANA_3_INPAINT_MIN_PIXELS;
    pipeline = pipeline.resize(target.width, target.height, {
      fit: isUpscale ? "outside" : "inside",
    });
  }

  const result = await pipeline.png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true });
  return { ...result, mimeType: "image/png" as const };
}

/**
 * Normalizes a white-on-black binary inpaint mask for Nano Banana 3.
 * Preserves WHITE = edit / BLACK = preserve (no negation or alpha inversion),
 * thresholds strictly to binary (0 / 255), and resizes with nearest-neighbor
 * when aspect ratios match within 2%, otherwise throws.
 */
export async function convertBinaryInpaintMask(
  bytes: Buffer,
  { width, height }: { width: number; height: number },
) {
  const meta = await sharp(bytes, { limitInputPixels: 100_000_000 }).metadata();
  const actual = orientedDimensions(meta);

  let pipeline = sharp(bytes, { limitInputPixels: 100_000_000 }).rotate();
  if (actual.width !== width || actual.height !== height) {
    const baseRatio = width / height;
    const maskRatio = actual.width / actual.height;
    const relDiff = Math.abs(maskRatio - baseRatio) / Math.max(baseRatio, maskRatio);
    if (relDiff > 0.02) {
      throw new Error("Inpaint mask dimensions must match the original image");
    }
    pipeline = pipeline.resize(width, height, { fit: "fill", kernel: "nearest" });
  }

  const grey = await pipeline
    .flatten({ background: "black" })
    .greyscale()
    .threshold(128)
    .raw()
    .toBuffer();
  let hasEditablePixel = false;
  for (let i = 0; i < grey.length; i += 1) {
    if (grey[i] === 255) {
      hasEditablePixel = true;
      break;
    }
  }
  if (!hasEditablePixel) {
    throw new Error("Inpaint mask selects no pixels");
  }

  const result = await sharp(grey, {
    raw: { width, height, channels: 1 },
  })
    .png({ compressionLevel: 9 })
    .toBuffer({ resolveWithObject: true });
  return { ...result, mimeType: "image/png" as const };
}

/**
 * Scans the alpha channel (alpha > 16), crops a transparent subject layer to its tight
 * visible bounding box as PNG, and returns normalized [0, 1] coordinates relative to
 * the full image plus `emptyAlpha` so callers can drop fully empty layers before billing.
 */
export async function trimTransparentSubjectPng(bytes: Buffer): Promise<{
  data: Buffer;
  info: OutputInfo;
  mimeType: "image/png";
  trimmedBbox: { x: number; y: number; w: number; h: number };
  emptyAlpha: boolean;
}> {
  const { data: raw, info: rawInfo } = await sharp(bytes, {
    limitInputPixels: LONG_IMAGE_INPUT_PIXELS,
  })
    .rotate()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = rawInfo;
  if (!width || !height || channels < 4) {
    throw new Error("image has no dimensions");
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width * channels;
    for (let x = 0; x < width; x += 1) {
      const alpha = raw[rowOffset + x * channels + (channels - 1)]!;
      if (alpha > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

  if (maxX < minX || maxY < minY) {
    const empty = await sharp({
      create: {
        width: 1,
        height: 1,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png({ compressionLevel: 9 })
      .toBuffer({ resolveWithObject: true });
    return {
      ...empty,
      mimeType: "image/png",
      trimmedBbox: {
        x: 0,
        y: 0,
        w: clamp01(1 / width),
        h: clamp01(1 / height),
      },
      emptyAlpha: true,
    };
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const cropped = await sharp(raw, {
    raw: { width, height, channels },
  })
    .extract({ left: minX, top: minY, width: cropW, height: cropH })
    .png({ compressionLevel: 9 })
    .toBuffer({ resolveWithObject: true });

  return {
    ...cropped,
    mimeType: "image/png",
    trimmedBbox: {
      x: clamp01(minX / width),
      y: clamp01(minY / height),
      w: clamp01(cropW / width),
      h: clamp01(cropH / height),
    },
    emptyAlpha: false,
  };
}
