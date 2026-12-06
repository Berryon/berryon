import sharp from "sharp";
import { z } from "zod";

const MAX_BYTES = 32 * 1024 * 1024;
const MAX_PIXELS = 48_000_000;
const unit = z.number().min(0).max(1);
export const regionSchema = z
  .object({ x: unit, y: unit, w: unit.positive(), h: unit.positive() })
  .refine(
    ({ x, y, w, h }) => x < 1 && y < 1 && x + w <= 1 && y + h <= 1,
    "Region must fit inside the image",
  );
type Region = z.infer<typeof regionSchema>;

function hex(rgb: number[]) {
  return `#${Buffer.from(rgb).toString("hex")}`;
}

function linear(byte: number) {
  const v = byte / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

const linearValues = Array.from({ length: 256 }, (_, i) => linear(i));
function luminance(r: number, g: number, b: number) {
  return 0.2126 * linearValues[r]! + 0.7152 * linearValues[g]! + 0.0722 * linearValues[b]!;
}

// sRGB to CIELAB, D65 reference white.
function lab(red: number, green: number, blue: number) {
  const r = linear(red),
    g = linear(green),
    b = linear(blue);
  const f = (t: number) => (t > (6 / 29) ** 3 ? Math.cbrt(t) : t / (3 * (6 / 29) ** 2) + 4 / 29);
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
  const y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
  const z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
  return { l: 116 * y - 16, a: 500 * (x - y), b: 200 * (y - z) };
}

function palette(data: Buffer) {
  const bins = new Map<number, { weight: number; r: number; g: number; b: number }>();
  let total = 0,
    light = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!,
      g = data[i + 1]!,
      b = data[i + 2]!,
      weight = data[i + 3]!;
    if (!weight) continue;
    total += weight;
    light += weight * luminance(r, g, b);
    const key = (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4);
    const bin = bins.get(key) ?? { weight: 0, r: 0, g: 0, b: 0 };
    bin.weight += weight;
    bin.r += weight * r;
    bin.g += weight * g;
    bin.b += weight * b;
    bins.set(key, bin);
  }
  return {
    averageLuminance: total ? light / total : null,
    palette: [...bins.values()]
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 8)
      .map((bin) => ({
        hex: hex([bin.r, bin.g, bin.b].map((sum) => Math.round(sum / bin.weight))),
        share: bin.weight / total,
      })),
  };
}

function regionFacts(data: Buffer) {
  const channels = Array.from({ length: 3 }, () => new Uint32Array(256));
  let total = 0,
    light = 0;
  for (let i = 0; i < data.length; i += 4) {
    const weight = data[i + 3]!;
    total += weight;
    light += weight * luminance(data[i]!, data[i + 1]!, data[i + 2]!);
    channels.forEach((hist, c) => {
      const v = data[i + c]!;
      hist[v] = hist[v]! + weight;
    });
  }
  if (!total) return { medianColor: null, averageLuminance: null };
  const median = channels.map((hist) => {
    let count = 0,
      lower = 0;
    for (let i = 0; i < 256; i++) {
      count += hist[i]!;
      if (count - hist[i]! < total / 2 && count >= total / 2) lower = i;
      if (count > total / 2) return Math.round((lower + i) / 2);
    }
    return 255;
  });
  return {
    medianColor: { hex: hex(median), lab: lab(median[0]!, median[1]!, median[2]!) },
    averageLuminance: light / total,
  };
}

export async function measureReference(
  userId: string,
  url: string,
  region: Region | undefined,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const { assertMediaResourceAccess, mediaResourceKey } = await import(
    "../../lib/media-resource-access"
  );
  const { readR2Bytes } = await import("../../lib/r2");
  await assertMediaResourceAccess(userId, [url]);
  const bytes = await readR2Bytes(mediaResourceKey(url), MAX_BYTES, signal);
  signal?.throwIfAborted();
  const source = () => sharp(bytes, { limitInputPixels: MAX_PIXELS }).timeout({ seconds: 5 });
  const meta = await source().metadata();
  if (!["jpeg", "png", "webp", "gif", "avif", "heif", "tiff"].includes(meta.format))
    throw new Error("Unsupported raster image format");
  const { width, height } = meta.autoOrient;
  const sample = (crop?: Region) => {
    let image = source().autoOrient();
    if (crop) {
      const left = Math.floor(crop.x * width),
        top = Math.floor(crop.y * height);
      image = image.extract({
        left,
        top,
        width: Math.max(1, Math.ceil((crop.x + crop.w) * width) - left),
        height: Math.max(1, Math.ceil((crop.y + crop.h) * height) - top),
      });
    }
    return image
      .resize(128, 128, { fit: "inside", withoutEnlargement: true })
      .toColourspace("srgb")
      .ensureAlpha()
      .raw()
      .toBuffer();
  };
  const colors = palette(await sample());
  signal?.throwIfAborted();
  const regionResult = region ? regionFacts(await sample(region)) : undefined;
  signal?.throwIfAborted();
  return {
    width,
    height,
    format: meta.compression === "av1" ? "avif" : meta.format,
    hasAlpha: meta.hasAlpha,
    fileSizeBytes: bytes.length,
    ...colors,
    region: regionResult,
    sampling:
      "First displayed frame, up to 128 pixels per edge for each sample. Colors and shares are opacity-weighted. Relative luminance ranges from 0 to 1. Region median uses sRGB channels and D65 CIELAB.",
  };
}
