// Shared by the UI and the worker. Keep DOM and tldraw dependencies out of this module.
export const INKVEC_VENDOR_BASE_URL = (
  import.meta.env?.VITE_INKVEC_VENDOR_BASE_URL || "https://img.berryon.ai/vendor/inkvec-0.3.1"
).replace(/\/+$/, "");
export const INKVEC_ASSETS = {
  "inkvec_wasm_bg.wasm": {
    bytes: 3462765,
    sha256: "1944185b2bbb5e4cb25cac1a941851c71356e134a4355ac9671b4b6bdd9437a4",
  },
} as const;

export function resolveInkvecAssetUrl(name: string, baseUrl: string, origin?: string): string {
  return new URL(`${baseUrl}/${name}`, origin).href;
}

const presets = {
  color: {},
  detail: { precision: 0.05, min_area: 1, colors: 128, merge: 0.02 },
  monochrome: { colors: 2, precision: 0.05, min_area: 0.5, harmonize: false },
  compact: { colors: 24, merge: 0.065, min_area: 4, content_units: true, editability: true },
};
export type InkvecPresetId = keyof typeof presets;

export interface InkvecRequest {
  blob: Blob;
  preset: InkvecPresetId;
  transparentBackground: boolean;
}

export function buildInkvecOptions({
  preset,
  transparentBackground,
}: Pick<InkvecRequest, "preset" | "transparentBackground">) {
  return { ...presets[preset], max_dim: 1536, no_background: transparentBackground };
}

function readAscii(bytes: Uint8Array, start: number, end: number) {
  return String.fromCharCode(...bytes.subarray(start, end));
}

function readU32Be(bytes: Uint8Array, offset: number) {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readU32Le(bytes: Uint8Array, offset: number) {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

/** Detects animated GIF, APNG (`acTL`), and animated WebP (`VP8X` anim flag / `ANIM` / `ANMF`). */
export function isAnimatedImageBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 6) return false;
  const head6 = readAscii(bytes, 0, 6);
  if (head6 === "GIF87a" || head6 === "GIF89a") return true;

  // PNG magic: 89 50 4E 47 0D 0A 1A 0A; APNG places acTL before the first IDAT chunk.
  if (
    bytes.length >= 8 &&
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
      const len = readU32Be(bytes, offset);
      const type = readAscii(bytes, offset + 4, offset + 8);
      if (type === "acTL") {
        return offset + 12 <= bytes.length ? readU32Be(bytes, offset + 8) > 1 : true;
      }
      if (type === "IDAT" || type === "IEND") break;
      const next = offset + 12 + len;
      if (next <= offset) break;
      offset = next;
    }
    return false;
  }

  // WebP container: RIFF <len> WEBP followed by even-padded chunks.
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 12) === "WEBP"
  ) {
    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const fourCC = readAscii(bytes, offset, offset + 4);
      const len = readU32Le(bytes, offset + 4);
      if (fourCC === "VP8X" && offset + 9 <= bytes.length && (bytes[offset + 8] & 0x02) !== 0) {
        return true;
      }
      if (fourCC === "ANIM" || fourCC === "ANMF") return true;
      const next = offset + 8 + len + (len & 1);
      if (next <= offset) break;
      offset = next;
    }
  }
  return false;
}

const MAX_CONTAINER_CHUNKS = 4096;

/** Walks PNG/WebP chunk headers past 64 KiB using Blob slices so large metadata never hides acTL/ANIM. */
export async function isAnimatedImageBlob(blob: Blob): Promise<boolean> {
  const head = new Uint8Array(await blob.slice(0, 65_536).arrayBuffer());
  if (isAnimatedImageBytes(head)) return true;
  if (blob.size <= 65_536 || head.length < 12) return false;

  if (
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47 &&
    head[4] === 0x0d &&
    head[5] === 0x0a &&
    head[6] === 0x1a &&
    head[7] === 0x0a
  ) {
    let offset = 8;
    for (let i = 0; i < MAX_CONTAINER_CHUNKS && offset + 12 <= blob.size; i++) {
      const hdr = new Uint8Array(await blob.slice(offset, offset + 12).arrayBuffer());
      if (hdr.length < 8) break;
      const len = readU32Be(hdr, 0);
      const type = readAscii(hdr, 4, 8);
      if (type === "acTL") {
        return hdr.length >= 12 ? readU32Be(hdr, 8) > 1 : true;
      }
      if (type === "IDAT" || type === "IEND") return false;
      const next = offset + 12 + len;
      if (next <= offset) break;
      offset = next;
    }
    return false;
  }

  if (readAscii(head, 0, 4) === "RIFF" && readAscii(head, 8, 12) === "WEBP") {
    let offset = 12;
    for (let i = 0; i < MAX_CONTAINER_CHUNKS && offset + 8 <= blob.size; i++) {
      const hdr = new Uint8Array(
        await blob.slice(offset, Math.min(blob.size, offset + 12)).arrayBuffer(),
      );
      if (hdr.length < 8) break;
      const fourCC = readAscii(hdr, 0, 4);
      const len = readU32Le(hdr, 4);
      if (fourCC === "VP8X" && hdr.length >= 9 && (hdr[8] & 0x02) !== 0) return true;
      if (fourCC === "ANIM" || fourCC === "ANMF") return true;
      if (fourCC === "VP8 " || fourCC === "VP8L") return false;
      const next = offset + 8 + len + (len & 1);
      if (next <= offset) break;
      offset = next;
    }
  }

  return false;
}

const COLOR_ATTR_RE = /(\b(?:fill|stroke|stop-color|flood-color)\s*=\s*)(["'])(.*?)\2/gi;
const STYLE_ATTR_RE = /(\bstyle\s*=\s*)(["'])(.*?)\2/gi;
const CSS_COLOR_TOKEN_RE = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)/gi;

function parseRgbLuminance(token: string): number | null {
  if (token.startsWith("#")) {
    const hex = token.slice(1);
    const full = hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex;
    if (full.length !== 6) return null;
    const r = Number.parseInt(full.slice(0, 2), 16);
    const g = Number.parseInt(full.slice(2, 4), 16);
    const b = Number.parseInt(full.slice(4, 6), 16);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const match = token.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (!match) return null;
  return 0.2126 * Number(match[1]) + 0.7152 * Number(match[2]) + 0.0722 * Number(match[3]);
}

/** Snaps all chromatic paint literals and gradient stops in an SVG strictly to `#000000`/`#ffffff`. */
export function enforceMonochromeSvg(svgText: string): string {
  const lumas: number[] = [];
  const collect = (value: string) => {
    for (const m of value.match(CSS_COLOR_TOKEN_RE) ?? []) {
      const luma = parseRgbLuminance(m);
      if (luma !== null) lumas.push(luma);
    }
  };
  svgText.replace(COLOR_ATTR_RE, (_, __, ___, val: string) => {
    collect(val);
    return "";
  });
  svgText.replace(STYLE_ATTR_RE, (_, __, ___, val: string) => {
    collect(val);
    return "";
  });
  if (lumas.length === 0) return svgText;
  const min = Math.min(...lumas);
  const max = Math.max(...lumas);
  const cutoff = min < 128 && max >= 128 ? 128 : max - min >= 8 ? (min + max) / 2 : 128;
  const snap = (value: string) =>
    value.replace(CSS_COLOR_TOKEN_RE, (token) => {
      const luma = parseRgbLuminance(token);
      if (luma === null) return token;
      return luma < cutoff ? "#000000" : "#ffffff";
    });
  return svgText
    .replace(
      COLOR_ATTR_RE,
      (_, prefix: string, q: string, val: string) => `${prefix}${q}${snap(val)}${q}`,
    )
    .replace(
      STYLE_ATTR_RE,
      (_, prefix: string, q: string, val: string) => `${prefix}${q}${snap(val)}${q}`,
    );
}
