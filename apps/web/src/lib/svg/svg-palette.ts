type RgbTuple = [number, number, number];

export interface SvgPaletteSwatch {
  hex: string;
  rgb: RgbTuple;
  members: string[];
  count: number;
}

const COLOR_ATTR_RE = /(\b(?:fill|stroke|stop-color)\s*=\s*["'])([^"']+)(["'])/gi;
const CSS_COLOR_DECL_RE = /(\b(?:fill|stroke|stop-color)\s*:\s*)([^;}"']+)/gi;

export function normalizeSvgColor(raw: string): { hex: string; rgb: RgbTuple } | null {
  const c = raw.trim().toLowerCase();
  if (!c || c === "none" || c === "transparent" || c === "currentcolor" || c.startsWith("url(")) {
    return null;
  }

  const hex6 = c.match(/^#([0-9a-f]{6})$/);
  if (hex6) {
    const n = Number.parseInt(hex6[1], 16);
    const rgb: RgbTuple = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    return { hex: `#${hex6[1].toUpperCase()}`, rgb };
  }

  const hex3 = c.match(/^#([0-9a-f]{3})$/);
  if (hex3) {
    const [r, g, b] = hex3[1].split("").map((ch) => Number.parseInt(ch + ch, 16));
    const hex = `#${[r, g, b]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()}`;
    return { hex, rgb: [r, g, b] };
  }

  const rgbMatch = c.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*[,/]\s*[\d.%]+)?\s*\)$/,
  );
  if (rgbMatch) {
    const rgb: RgbTuple = [
      Math.min(255, Number(rgbMatch[1])),
      Math.min(255, Number(rgbMatch[2])),
      Math.min(255, Number(rgbMatch[3])),
    ];
    const hex = `#${rgb
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()}`;
    return { hex, rgb };
  }

  if (c === "white") return { hex: "#FFFFFF", rgb: [255, 255, 255] };
  if (c === "black") return { hex: "#000000", rgb: [0, 0, 0] };
  return null;
}

function rgbDistance(a: RgbTuple, b: RgbTuple): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export const SVG_TRANSPARENT_COLOR = "none" as const;
export const SVG_INLINE_SWATCH_LIMIT = 6 as const;

export function isTransparentSvgOverride(value: string | undefined): boolean {
  if (!value) return false;
  const lower = value.trim().toLowerCase();
  return lower === "none" || lower === "transparent";
}

/**
 * Extracts dominant SVG palette colors from attributes and `<style>` rules,
 * clustering near-duplicate shades into concise UI swatches.
 */
export function extractSvgPalette(svgText: string, maxSwatches = 16): SvgPaletteSwatch[] {
  const counts = new Map<string, { rgb: RgbTuple; count: number }>();

  const record = (raw: string) => {
    const parsed = normalizeSvgColor(raw);
    if (!parsed) return;
    const prev = counts.get(parsed.hex);
    counts.set(parsed.hex, {
      rgb: parsed.rgb,
      count: (prev?.count ?? 0) + 1,
    });
  };

  for (const match of svgText.matchAll(COLOR_ATTR_RE)) record(match[2]);
  for (const match of svgText.matchAll(CSS_COLOR_DECL_RE)) record(match[2]);

  const sorted = [...counts.entries()].sort((a, b) => b[1].count - a[1].count);
  const clusters: SvgPaletteSwatch[] = [];

  for (const [hex, info] of sorted) {
    const existing = clusters.find((c) => rgbDistance(c.rgb, info.rgb) <= 28);
    if (existing) {
      existing.count += info.count;
      existing.members.push(hex);
    } else {
      clusters.push({
        hex,
        rgb: info.rgb,
        members: [hex],
        count: info.count,
      });
    }
  }

  clusters.sort((a, b) => b.count - a.count);
  return clusters.slice(0, maxSwatches);
}

/**
 * Applies user swatch overrides across `#hex`, `rgb(...)`, and `<stop stop-color>`
 * declarations in O(N) without mutating or calling any external service.
 */
export function applySvgColorOverrides(
  baseSvgText: string,
  overrides: Record<string, string> | undefined,
  palette?: SvgPaletteSwatch[],
): string {
  if (!overrides) return baseSvgText;
  const replacementMap = new Map<string, string>();
  const resolvedPalette = palette ?? extractSvgPalette(baseSvgText, 24);

  for (const [sourceHex, targetColor] of Object.entries(overrides)) {
    const normalizedSource = normalizeSvgColor(sourceHex);
    if (!normalizedSource) continue;
    const resolvedTarget = isTransparentSvgOverride(targetColor)
      ? SVG_TRANSPARENT_COLOR
      : normalizeSvgColor(targetColor)?.hex;
    if (!resolvedTarget) continue;
    replacementMap.set(normalizedSource.hex, resolvedTarget);
    const cluster = resolvedPalette.find((c) => c.hex === normalizedSource.hex);
    if (cluster) {
      for (const memberHex of cluster.members) {
        replacementMap.set(memberHex, resolvedTarget);
      }
    }
  }

  if (replacementMap.size === 0) return baseSvgText;

  return baseSvgText
    .replace(COLOR_ATTR_RE, (full, prefix: string, value: string, suffix: string) => {
      const parsed = normalizeSvgColor(value);
      if (!parsed) return full;
      const next = replacementMap.get(parsed.hex);
      if (!next) return full;
      if (next === SVG_TRANSPARENT_COLOR && /^stop-color\b/i.test(prefix.trim())) {
        return `${prefix}#000000${suffix} stop-opacity="0"`;
      }
      return `${prefix}${next}${suffix}`;
    })
    .replace(CSS_COLOR_DECL_RE, (full, prefix: string, value: string) => {
      const parsed = normalizeSvgColor(value);
      if (!parsed) return full;
      const next = replacementMap.get(parsed.hex);
      if (!next) return full;
      if (next === SVG_TRANSPARENT_COLOR && /^stop-color\b/i.test(prefix.trim())) {
        return `${prefix}#000000; stop-opacity: 0`;
      }
      return `${prefix}${next}`;
    });
}

export const SVG_RECOLOR_PRESETS = [
  "#111827",
  "#2563EB",
  "#0EA5E9",
  "#14B8A6",
  "#16A34A",
  "#84CC16",
  "#EAB308",
  "#F97316",
  "#EF4444",
  "#EC4899",
  "#8B5CF6",
  "#6366F1",
  "#92400E",
  "#64748B",
  "#FFFFFF",
] as const;
