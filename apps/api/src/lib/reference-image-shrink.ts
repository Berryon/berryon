import sharp from "sharp";

const MAX_DIMENSION = 4096;
const MIN_SHORT_SIDE = 1024;
const TARGET_BYTES = 2 * 1024 * 1024;
const SMALL_ENOUGH_BYTES = 1024 * 1024;
const MAX_INPUT_PIXELS = 120_000_000;
const JPEG_STEPS = [
  { scale: 1, quality: 90 },
  { scale: 1, quality: 82 },
  { scale: 0.75, quality: 82 },
] as const;

export async function shrinkReferenceImage(
  bytes: Buffer,
): Promise<{ data: Buffer; mimeType: "image/jpeg" | "image/png" } | null> {
  const open = () => sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS });
  const metadata = await open()
    .metadata()
    .catch(() => null);
  if (!metadata?.width || !metadata.height || (metadata.pages ?? 1) > 1) return null;
  const long = Math.max(metadata.width, metadata.height);
  const short = Math.min(metadata.width, metadata.height);
  const fit = Math.min(1, Math.max(MAX_DIMENSION / long, MIN_SHORT_SIDE / short));
  const enough = metadata.format === "jpeg" ? TARGET_BYTES : SMALL_ENOUGH_BYTES;
  if (fit === 1 && bytes.length <= enough) return null;
  const resized = (scale: number) => {
    const image = open().rotate();
    if (scale === 1) return image;
    const size = Math.max(1, Math.round(long * scale));
    return image.resize(size, size, { fit: "inside", withoutEnlargement: true });
  };
  try {
    if (!(await open().stats()).isOpaque) {
      if (fit === 1) return null;
      return { data: await resized(fit).png().toBuffer(), mimeType: "image/png" };
    }
    let data = bytes;
    for (const { scale, quality } of JPEG_STEPS) {
      const readable = Math.min(fit, MIN_SHORT_SIDE / short);
      data = await resized(Math.max(fit * scale, readable))
        .jpeg({ quality, chromaSubsampling: "4:4:4" })
        .toBuffer();
      if (data.length <= TARGET_BYTES) break;
    }
    if (fit === 1 && data.length > bytes.length * 0.8) return null;
    return { data, mimeType: "image/jpeg" };
  } catch {
    return null;
  }
}
