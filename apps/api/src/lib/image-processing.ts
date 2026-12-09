import sharp from "sharp";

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

  const encode = async (targetMaxDimension: number | undefined, quality: number) => {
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
      .toFormat(format, { quality, compressionLevel: 9 })
      .toBuffer({ resolveWithObject: true });
  };

  let currentMaxDimension = needsResize ? options.resizeMaxDimension : undefined;
  let result = await encode(currentMaxDimension, 90);

  if (options.maxBytes !== undefined && result.info.size > options.maxBytes) {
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
      result = await encode(currentMaxDimension, format === "jpeg" ? 72 : 90);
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
  return image.png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true });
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
