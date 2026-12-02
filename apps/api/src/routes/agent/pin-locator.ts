import sharp from "sharp";

/**
 * Model-only locator views for image pins. Markers are drawn on separate copies of the
 * upright original; the artwork itself and the clean original are never modified.
 * Digits use vector seven-segment paths so rendering never depends on installed fonts.
 */

const LOCATOR_MAX_EDGE = 1024;
const DETAIL_EDGE = 320;
const DETAIL_SPAN = 0.3;
const MARKER_COLOR = "#ff1f8f";
const MAX_INPUT_PIXELS = 100_000_000;

export interface PinMarker {
  number: number;
  x: number;
  y: number;
}

export interface PinLocatorViews {
  width: number;
  height: number;
  locatorDataUrl: string;
  details: Array<{ number: number; dataUrl: string }>;
}

// Segments a-g of a seven-segment digit in a 6x10 box.
const SEGMENTS: Record<string, string> = {
  a: "M1 0H5",
  b: "M6 1V4.5",
  c: "M6 5.5V9",
  d: "M1 10H5",
  e: "M0 5.5V9",
  f: "M0 1V4.5",
  g: "M1 5H5",
};
const DIGITS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgedc",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
};

function digitPaths(value: number) {
  return [...String(value)]
    .map((char, index) => {
      const d = [...(DIGITS[char] ?? "")].map((segment) => SEGMENTS[segment]).join(" ");
      return `<path d="${d}" transform="translate(${index * 9} 0)"/>`;
    })
    .join("");
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** One ring per pin, centered on the exact point, plus a numbered tag offset from it. */
export function buildPinMarkerSvg(markers: PinMarker[], width: number, height: number) {
  const unit = Math.max(1, Math.min(width, height) / 512);
  const ring = 11 * unit;
  const tag = 22 * unit;
  const body = markers
    .map((marker) => {
      const cx = marker.x * width;
      const cy = marker.y * height;
      const digits = String(marker.number).length;
      const tagWidth = tag * (0.55 + digits * 0.45);
      const tx = clamp(cx + ring * 1.1, 0, width - tagWidth);
      const ty = clamp(cy - ring * 1.1 - tag, 0, height - tag);
      const scale = (tag * 0.56) / 10;
      const glyphWidth = (digits * 9 - 3) * scale;
      return [
        `<line x1="${cx}" y1="${cy}" x2="${tx + tagWidth / 2}" y2="${ty + tag / 2}" stroke="white" stroke-width="${3.2 * unit}"/>`,
        `<line x1="${cx}" y1="${cy}" x2="${tx + tagWidth / 2}" y2="${ty + tag / 2}" stroke="${MARKER_COLOR}" stroke-width="${1.6 * unit}"/>`,
        `<circle cx="${cx}" cy="${cy}" r="${ring}" fill="none" stroke="white" stroke-width="${4.4 * unit}"/>`,
        `<circle cx="${cx}" cy="${cy}" r="${ring}" fill="none" stroke="${MARKER_COLOR}" stroke-width="${2.4 * unit}"/>`,
        `<circle cx="${cx}" cy="${cy}" r="${1.6 * unit}" fill="${MARKER_COLOR}" stroke="white" stroke-width="${0.8 * unit}"/>`,
        `<rect x="${tx}" y="${ty}" width="${tagWidth}" height="${tag}" rx="${tag / 2}" fill="${MARKER_COLOR}" stroke="white" stroke-width="${1.6 * unit}"/>`,
        `<g transform="translate(${tx + (tagWidth - glyphWidth) / 2} ${ty + tag * 0.22}) scale(${scale})" fill="none" stroke="white" stroke-width="1.7" stroke-linecap="round">${digitPaths(marker.number)}</g>`,
      ].join("");
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
}

/** Upright size after EXIF orientation, matching browser rendering of the original. */
export async function readUprightImageSize(bytes: Buffer) {
  const metadata = await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  if (!metadata.width || !metadata.height) throw new Error("Pinned image has no dimensions");
  const rotated = [5, 6, 7, 8].includes(metadata.orientation ?? 1);
  return rotated
    ? { width: metadata.height, height: metadata.width }
    : { width: metadata.width, height: metadata.height };
}

function toDataUrl(buffer: Buffer) {
  return `data:image/jpeg;base64,${buffer.toString("base64")}`;
}

function upright(bytes: Buffer) {
  return sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
}

async function renderDetail(
  bytes: Buffer,
  size: { width: number; height: number },
  pin: PinMarker,
) {
  const shortEdge = Math.min(size.width, size.height);
  const span = Math.min(shortEdge, Math.max(16, Math.round(shortEdge * DETAIL_SPAN)));
  const left = clamp(Math.round(pin.x * size.width - span / 2), 0, size.width - span);
  const top = clamp(Math.round(pin.y * size.height - span / 2), 0, size.height - span);
  const crop = await upright(bytes)
    .extract({ left, top, width: span, height: span })
    .resize({ width: DETAIL_EDGE, height: DETAIL_EDGE, fit: "inside" })
    .toBuffer({ resolveWithObject: true });
  const marker = {
    number: pin.number,
    x: (pin.x * size.width - left) / span,
    y: (pin.y * size.height - top) / span,
  };
  const svg = buildPinMarkerSvg([marker], crop.info.width, crop.info.height);
  const output = await sharp(crop.data)
    .composite([{ input: Buffer.from(svg) }])
    .jpeg({ quality: 82 })
    .toBuffer();
  return { number: pin.number, dataUrl: toDataUrl(output) };
}

/** Render the numbered locator copy and a close-up of each pin from one original. */
export async function renderPinLocatorViews(
  bytes: Buffer,
  markers: PinMarker[],
  options: { maxDetails?: number } = {},
): Promise<PinLocatorViews> {
  const size = await readUprightImageSize(bytes);
  const base = await upright(bytes)
    .resize({
      width: LOCATOR_MAX_EDGE,
      height: LOCATOR_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .toBuffer({ resolveWithObject: true });
  const svg = buildPinMarkerSvg(markers, base.info.width, base.info.height);
  const locator = await sharp(base.data)
    .composite([{ input: Buffer.from(svg) }])
    .jpeg({ quality: 80 })
    .toBuffer();
  const details = await Promise.all(
    markers
      .slice(0, options.maxDetails ?? markers.length)
      .map((marker) => renderDetail(bytes, size, marker)),
  );
  return { ...size, locatorDataUrl: toDataUrl(locator), details };
}
