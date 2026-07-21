import sharp from "sharp";

const CONTENT_TYPE_BY_FORMAT: Readonly<Record<string, string>> = {
  avif: "image/avif",
  gif: "image/gif",
  heif: "image/heif",
  jp2: "image/jp2",
  jpeg: "image/jpeg",
  jxl: "image/jxl",
  png: "image/png",
  svg: "image/svg+xml",
  tiff: "image/tiff",
  webp: "image/webp",
};

export type EditTextLabProviderOutputInspection = {
  contentType: string;
  dimensions: { width: number; height: number } | null;
  isValidPng: boolean;
};

export async function inspectEditTextLabProviderOutput(
  bytes: Buffer,
): Promise<EditTextLabProviderOutputInspection> {
  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    metadata = await sharp(bytes, { failOn: "error" }).metadata();
  } catch {
    return { contentType: "application/octet-stream", dimensions: null, isValidPng: false };
  }

  const contentType = metadata.format
    ? (CONTENT_TYPE_BY_FORMAT[metadata.format] ?? "application/octet-stream")
    : "application/octet-stream";
  if (metadata.format !== "png" || !metadata.width || !metadata.height) {
    return { contentType, dimensions: null, isValidPng: false };
  }

  try {
    await sharp(bytes, { failOn: "error" }).raw().toBuffer();
  } catch {
    return { contentType: "application/octet-stream", dimensions: null, isValidPng: false };
  }

  return {
    contentType,
    dimensions: { width: metadata.width, height: metadata.height },
    isValidPng: true,
  };
}
