// Shared by the worker and SVG tests. Keep DOM and tldraw dependencies out of this module.
export type ExifOrientation = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

const ORIENTATION_TAG = 0x0112;

function readAscii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end));
}

function readU16(bytes: Uint8Array, offset: number, littleEndian: boolean): number {
  return littleEndian
    ? bytes[offset] | (bytes[offset + 1] << 8)
    : (bytes[offset] << 8) | bytes[offset + 1];
}

function readU32(bytes: Uint8Array, offset: number, littleEndian: boolean): number {
  if (littleEndian) {
    return (
      (bytes[offset] |
        (bytes[offset + 1] << 8) |
        (bytes[offset + 2] << 16) |
        (bytes[offset + 3] << 24)) >>>
      0
    );
  }
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function parseTiffOrientation(bytes: Uint8Array, tiffStart: number): ExifOrientation {
  if (tiffStart < 0 || tiffStart + 8 > bytes.length) return 1;
  const order = readAscii(bytes, tiffStart, tiffStart + 2);
  const littleEndian = order === "II" ? true : order === "MM" ? false : null;
  if (littleEndian === null) return 1;
  if (readU16(bytes, tiffStart + 2, littleEndian) !== 0x002a) return 1;

  const ifdRel = readU32(bytes, tiffStart + 4, littleEndian);
  const ifdOffset = tiffStart + ifdRel;
  if (ifdOffset + 2 > bytes.length) return 1;
  const count = readU16(bytes, ifdOffset, littleEndian);
  for (let i = 0; i < count; i++) {
    const entry = ifdOffset + 2 + i * 12;
    if (entry + 12 > bytes.length) break;
    if (readU16(bytes, entry, littleEndian) !== ORIENTATION_TAG) continue;
    const type = readU16(bytes, entry + 2, littleEndian);
    const valCount = readU32(bytes, entry + 4, littleEndian);
    if (type !== 3 || valCount < 1) return 1;
    const value = readU16(bytes, entry + 8, littleEndian);
    return value >= 1 && value <= 8 ? (value as ExifOrientation) : 1;
  }
  return 1;
}

function hasExifPrefix(bytes: Uint8Array, offset: number): boolean {
  return (
    offset + 6 <= bytes.length &&
    bytes[offset] === 0x45 &&
    bytes[offset + 1] === 0x78 &&
    bytes[offset + 2] === 0x69 &&
    bytes[offset + 3] === 0x66 &&
    bytes[offset + 4] === 0 &&
    bytes[offset + 5] === 0
  );
}

/** Reads EXIF IFD0 Orientation (1..8) from JPEG APP1, PNG eXIf, or WebP EXIF bytes. */
export function readExifOrientation(bytes: Uint8Array): ExifOrientation {
  if (bytes.length < 12) return 1;

  // JPEG SOI (FF D8)
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 <= bytes.length) {
      while (offset < bytes.length && bytes[offset] !== 0xff) offset++;
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      if (offset >= bytes.length) break;
      const marker = bytes[offset++];
      if (marker === 0 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (marker === 0xd9 || marker === 0xda) break;
      if (offset + 2 > bytes.length) break;
      const segLen = readU16(bytes, offset, false);
      if (segLen < 2 || offset + segLen > bytes.length) break;
      if (marker === 0xe1 && hasExifPrefix(bytes, offset + 2)) {
        return parseTiffOrientation(bytes, offset + 8);
      }
      offset += segLen;
    }
    return 1;
  }

  // PNG (89 50 4E 47 0D 0A 1A 0A)
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    let offset = 8;
    while (offset + 12 <= bytes.length) {
      const len = readU32(bytes, offset, false);
      const type = readAscii(bytes, offset + 4, offset + 8);
      if (type === "eXIf") {
        const start = offset + 8;
        const tiffStart = hasExifPrefix(bytes, start) ? start + 6 : start;
        return parseTiffOrientation(bytes, tiffStart);
      }
      if (type === "IDAT" || type === "IEND") break;
      const next = offset + 12 + len;
      if (next <= offset) break;
      offset = next;
    }
    return 1;
  }

  // WebP (RIFF <len> WEBP)
  if (readAscii(bytes, 0, 4) === "RIFF" && readAscii(bytes, 8, 12) === "WEBP") {
    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const fourCC = readAscii(bytes, offset, offset + 4);
      const len = readU32(bytes, offset + 4, true);
      if (fourCC === "EXIF") {
        const start = offset + 8;
        const tiffStart = hasExifPrefix(bytes, start) ? start + 6 : start;
        return parseTiffOrientation(bytes, tiffStart);
      }
      const next = offset + 8 + len + (len & 1);
      if (next <= offset) break;
      offset = next;
    }
  }

  return 1;
}

function readNumberAttr(attrs: string, name: string): number | null {
  const match = attrs.match(
    new RegExp(`\\b${name}\\s*=\\s*(?:"([0-9.]+)(?:px)?"|'([0-9.]+)(?:px)?')`, "i"),
  );
  if (!match) return null;
  const num = Number(match[1] ?? match[2]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function readSvgBox(attrs: string) {
  const vb = attrs.match(/\bviewBox\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  if (vb) {
    const nums = (vb[1] ?? vb[2] ?? "")
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (nums.length === 4 && nums.every(Number.isFinite) && nums[2] > 0 && nums[3] > 0) {
      return { minX: nums[0], minY: nums[1], width: nums[2], height: nums[3] };
    }
  }
  const width = readNumberAttr(attrs, "width");
  const height = readNumberAttr(attrs, "height");
  if (width && height) return { minX: 0, minY: 0, width, height };
  return null;
}

/** Transforms a traced SVG into upright display coordinates when raster pre-normalization is unavailable. */
export function applyExifOrientationToSvg(svgText: string, orientation: ExifOrientation): string {
  if (orientation === 1) return svgText;
  const openMatch = svgText.match(/<svg\b([^>]*)>/i);
  const closeIdx = svgText.lastIndexOf("</svg>");
  if (!openMatch || openMatch.index === undefined || closeIdx < 0) return svgText;
  const openEnd = openMatch.index + openMatch[0].length;
  if (closeIdx < openEnd) return svgText;

  const box = readSvgBox(openMatch[1]);
  if (!box) return svgText;
  const { minX, minY, width: w, height: h } = box;
  const swapped = orientation >= 5;
  const outW = swapped ? h : w;
  const outH = swapped ? w : h;
  const originShift = minX !== 0 || minY !== 0 ? ` translate(${-minX} ${-minY})` : "";
  const opByOrientation: Record<Exclude<ExifOrientation, 1>, string> = {
    2: `translate(${w} 0) scale(-1 1)`,
    3: `translate(${w} ${h}) scale(-1 -1)`,
    4: `translate(0 ${h}) scale(1 -1)`,
    5: "matrix(0 1 1 0 0 0)",
    6: `translate(${h} 0) rotate(90)`,
    7: `translate(${h} ${w}) scale(-1 -1) matrix(0 1 1 0 0 0)`,
    8: `translate(0 ${w}) rotate(-90)`,
  };
  const transform = `${opByOrientation[orientation]}${originShift}`;

  const cleanedAttrs = openMatch[1]
    .replace(/\s+(?:viewBox|width|height)\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")
    .trimEnd();
  const nextOpen = `<svg${cleanedAttrs} viewBox="0 0 ${outW} ${outH}" width="${outW}" height="${outH}">`;
  const inner = svgText.slice(openEnd, closeIdx);
  return `${svgText.slice(0, openMatch.index)}${nextOpen}<g transform="${transform}">${inner}</g>${svgText.slice(closeIdx)}`;
}
