import type { EditableLayer, LayerMetadata } from "@repo/shared";
import sharp from "sharp";
import type { GenerateImageResult } from "./generation-types";
import { prepareImage, trimTransparentSubjectPng } from "./image-processing";

type Matrix2D = readonly [number, number, number, number, number, number];
type BBox = { minX: number; minY: number; maxX: number; maxY: number };

interface SvgNode {
  tag: string;
  attrs: Record<string, string>;
  children: Array<SvgNode | string>;
}

const IDENTITY_MATRIX: Matrix2D = [1, 0, 0, 1, 0, 0];
const VECTOR_TAGS = new Set(["rect", "circle", "ellipse", "path", "polygon", "polyline", "line"]);
const DANGEROUS_TAGS = [
  "script",
  "foreignObject",
  "iframe",
  "object",
  "embed",
  "applet",
  "audio",
  "video",
  "meta",
  "link",
];
const SAFE_DATA_IMAGE_URI = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i;
const COLOR_HEX_MAP: Record<string, string> = {
  black: "#000000",
  white: "#ffffff",
  red: "#ff0000",
  green: "#008000",
  blue: "#0000ff",
  gray: "#808080",
  grey: "#808080",
};

function decodeXmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (full, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower === "amp") return "&";
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "quot") return '"';
    if (lower === "apos") return "'";
    if (lower.startsWith("#x")) {
      const code = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    if (lower.startsWith("#")) {
      const code = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    return full;
  });
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sanitizeUrlValue(raw: string): string {
  const trimmed = decodeXmlEntities(raw).trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("#")) return trimmed;
  if (SAFE_DATA_IMAGE_URI.test(trimmed)) return trimmed.replace(/\s+/g, "");
  return "";
}

function parseLength(raw: string | undefined): number | null {
  if (!raw) return null;
  const parsed = Number.parseFloat(raw.trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseSvgDimensions(rootAttrs: Record<string, string>): {
  width: number;
  height: number;
  viewBox: string;
} {
  const vbParts = (rootAttrs.viewBox ?? rootAttrs.viewbox ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const vbValid =
    vbParts.length === 4 &&
    vbParts.every((n) => Number.isFinite(n)) &&
    vbParts[2] > 0 &&
    vbParts[3] > 0;
  const attrW = parseLength(rootAttrs.width);
  const attrH = parseLength(rootAttrs.height);
  const width = vbValid ? vbParts[2] : (attrW ?? 1024);
  const height = vbValid ? vbParts[3] : (attrH ?? 1024);
  const viewBox = vbValid ? vbParts.join(" ") : `0 0 ${width} ${height}`;
  return { width, height, viewBox };
}

function parseAttributes(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const match of rawAttrs.matchAll(attrRe)) {
    const key = match[1] ?? "";
    const val = match[2] ?? match[3] ?? "";
    attrs[key] = decodeXmlEntities(val);
  }
  return attrs;
}

/**
 * Strips scripts, foreign objects, inline event handlers, and external URLs
 * from untrusted provider SVGs while preserving safe inline raster images and local defs.
 */
export function sanitizeServerSvgDocument(rawSvg: string): {
  svgText: string;
  width: number;
  height: number;
} {
  let cleaned = rawSvg
    .replace(/^\uFEFF/, "")
    .replace(/<\?[\s\S]*?\?>/g, "")
    .replace(/<!(?:DOCTYPE|ENTITY)[\s\S]*?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();

  for (const tag of DANGEROUS_TAGS) {
    cleaned = cleaned
      .replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi"), "")
      .replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi"), "");
  }

  cleaned = cleaned.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  cleaned = cleaned.replace(
    /\s(href|xlink:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (_full, attrName: string, dbl: string | undefined, sgl: string | undefined) => {
      const safe = sanitizeUrlValue(dbl ?? sgl ?? "");
      return safe ? ` ${attrName}="${escapeXmlAttr(safe)}"` : "";
    },
  );
  cleaned = cleaned.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi, (_m, a, b, c) => {
    const candidate = (a ?? b ?? c ?? "").trim();
    return candidate.startsWith("#") ? `url(${candidate})` : "none";
  });

  const startIdx = cleaned.search(/<svg\b/i);
  const endMatch = /<\/svg\s*>/i.exec(cleaned);
  if (startIdx < 0 || !endMatch) {
    throw new Error("Invalid SVG document: missing root <svg> element");
  }
  const svgSlice = cleaned.slice(startIdx, endMatch.index + endMatch[0].length);
  const openTagMatch = /^<svg\b([^>]*)>/i.exec(svgSlice);
  if (!openTagMatch) {
    throw new Error("Invalid SVG document: malformed <svg> opening tag");
  }

  const attrs = parseAttributes(openTagMatch[1] ?? "");
  const { width, height, viewBox } = parseSvgDimensions(attrs);
  attrs.xmlns = "http://www.w3.org/2000/svg";
  attrs.viewBox = viewBox;
  attrs.width = String(Math.round(width));
  attrs.height = String(Math.round(height));

  const rebuiltAttrs = Object.entries(attrs)
    .map(([k, v]) => `${k}="${escapeXmlAttr(v)}"`)
    .join(" ");
  const normalizedSvg = `<svg ${rebuiltAttrs}>${svgSlice.slice(openTagMatch[0].length)}`;

  return { svgText: normalizedSvg, width: Math.round(width), height: Math.round(height) };
}

function parseSvgTree(svgText: string): SvgNode {
  const root: SvgNode = { tag: "__root__", attrs: {}, children: [] };
  const stack: SvgNode[] = [root];
  const tokenRe = /<(\/?)([a-zA-Z_:][\w:.-]*)([^>]*?)(\/?)>/g;
  let lastIndex = 0;

  while (true) {
    const match = tokenRe.exec(svgText);
    if (!match) break;
    const [full, slash, rawTag, rawAttrs, selfClose] = match;
    if (match.index > lastIndex) {
      stack[stack.length - 1]?.children.push(svgText.slice(lastIndex, match.index));
    }
    lastIndex = match.index + full.length;
    const tag = rawTag.toLowerCase();

    if (slash) {
      for (let i = stack.length - 1; i >= 1; i -= 1) {
        if (stack[i]?.tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const node: SvgNode = { tag, attrs: parseAttributes(rawAttrs), children: [] };
    stack[stack.length - 1]?.children.push(node);

    if (selfClose) continue;

    if (tag === "style") {
      const closeRe = /<\/style\s*>/gi;
      closeRe.lastIndex = lastIndex;
      const closeMatch = closeRe.exec(svgText);
      if (closeMatch) {
        node.children.push(svgText.slice(lastIndex, closeMatch.index));
        tokenRe.lastIndex = closeMatch.index + closeMatch[0].length;
        lastIndex = tokenRe.lastIndex;
      }
      continue;
    }

    stack.push(node);
  }

  const svgNode = root.children.find((child): child is SvgNode => typeof child !== "string");
  if (svgNode?.tag !== "svg") {
    throw new Error("Failed to parse sanitized SVG tree");
  }
  return svgNode;
}

function serializeSvgNode(node: SvgNode): string {
  const attrs = Object.entries(node.attrs)
    .map(([k, v]) => ` ${k}="${escapeXmlAttr(v)}"`)
    .join("");
  if (node.children.length === 0) {
    return `<${node.tag}${attrs}/>`;
  }
  const inner = node.children
    .map((child) => (typeof child === "string" ? child : serializeSvgNode(child)))
    .join("");
  return `<${node.tag}${attrs}>${inner}</${node.tag}>`;
}

function multiplyMatrix(m1: Matrix2D, m2: Matrix2D): Matrix2D {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function parseTransformList(transform: string | undefined, base: Matrix2D): Matrix2D {
  if (!transform) return base;
  let current = base;
  const opRe = /(matrix|translate|scale|rotate)\s*\(([^)]*)\)/gi;
  for (const match of transform.matchAll(opRe)) {
    const op = match[1].toLowerCase();
    const nums = match[2]
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (nums.some((n) => !Number.isFinite(n))) continue;
    let next: Matrix2D = IDENTITY_MATRIX;
    if (op === "matrix" && nums.length >= 6) {
      next = [nums[0], nums[1], nums[2], nums[3], nums[4], nums[5]];
    } else if (op === "translate") {
      next = [1, 0, 0, 1, nums[0] ?? 0, nums[1] ?? 0];
    } else if (op === "scale") {
      const sx = nums[0] ?? 1;
      next = [sx, 0, 0, nums[1] ?? sx, 0, 0];
    } else if (op === "rotate" && nums.length >= 1) {
      const rad = (nums[0] * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      if (nums.length >= 3) {
        const [, cx, cy] = nums;
        next = multiplyMatrix(
          [1, 0, 0, 1, cx, cy],
          multiplyMatrix([cos, sin, -sin, cos, 0, 0], [1, 0, 0, 1, -cx, -cy]),
        );
      } else {
        next = [cos, sin, -sin, cos, 0, 0];
      }
    }
    current = multiplyMatrix(current, next);
  }
  return current;
}

function applyMatrix(m: Matrix2D, x: number, y: number): { x: number; y: number } {
  return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
}

function extendBox(box: BBox | null, x: number, y: number): BBox {
  if (!box) return { minX: x, minY: y, maxX: x, maxY: y };
  return {
    minX: Math.min(box.minX, x),
    minY: Math.min(box.minY, y),
    maxX: Math.max(box.maxX, x),
    maxY: Math.max(box.maxY, y),
  };
}

function mergeBoxes(a: BBox | null, b: BBox | null): BBox | null {
  if (!a) return b;
  if (!b) return a;
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

function pathBBox(d: string, matrix: Matrix2D): BBox | null {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return null;
  let box: BBox | null = null;
  let cmd = "";
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let i = 0;
  const addPt = (x: number, y: number) => {
    const p = applyMatrix(matrix, x, y);
    box = extendBox(box, p.x, p.y);
  };
  const nextNum = () => {
    const raw = tokens[i++];
    const n = raw !== undefined ? Number(raw) : Number.NaN;
    return Number.isFinite(n) ? n : 0;
  };
  const hasNum = () => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]!);

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i]!)) {
      cmd = tokens[i++]!;
      if (cmd === "Z" || cmd === "z") {
        cx = sx;
        cy = sy;
      }
      continue;
    }
    const rel = cmd >= "a" && cmd <= "z";
    const upper = cmd.toUpperCase();
    if (upper === "M" || upper === "L" || upper === "T") {
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      addPt(x, y);
      cx = x;
      cy = y;
      if (upper === "M") {
        sx = x;
        sy = y;
        cmd = rel ? "l" : "L";
      }
    } else if (upper === "H") {
      cx = nextNum() + (rel ? cx : 0);
      addPt(cx, cy);
    } else if (upper === "V") {
      cy = nextNum() + (rel ? cy : 0);
      addPt(cx, cy);
    } else if (upper === "C") {
      for (let k = 0; k < 2; k += 1) addPt(nextNum() + (rel ? cx : 0), nextNum() + (rel ? cy : 0));
      cx = nextNum() + (rel ? cx : 0);
      cy = nextNum() + (rel ? cy : 0);
      addPt(cx, cy);
    } else if (upper === "S" || upper === "Q") {
      addPt(nextNum() + (rel ? cx : 0), nextNum() + (rel ? cy : 0));
      cx = nextNum() + (rel ? cx : 0);
      cy = nextNum() + (rel ? cy : 0);
      addPt(cx, cy);
    } else if (upper === "A") {
      nextNum();
      nextNum();
      nextNum();
      nextNum();
      nextNum();
      cx = nextNum() + (rel ? cx : 0);
      cy = nextNum() + (rel ? cy : 0);
      addPt(cx, cy);
    } else if (!hasNum()) {
      i += 1;
    } else {
      i += 1;
    }
  }
  return box;
}

function vectorNodeBBox(node: SvgNode, matrix: Matrix2D): BBox | null {
  const num = (key: string, fallback = 0) => {
    const parsed = Number.parseFloat(node.attrs[key] ?? "");
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  let box: BBox | null = null;
  if (node.tag === "rect") {
    const x = num("x");
    const y = num("y");
    const w = num("width");
    const h = num("height");
    for (const [px, py] of [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ]) {
      const p = applyMatrix(matrix, px, py);
      box = extendBox(box, p.x, p.y);
    }
  } else if (node.tag === "circle" || node.tag === "ellipse") {
    const cx = num("cx");
    const cy = num("cy");
    const rx = node.tag === "circle" ? num("r") : num("rx");
    const ry = node.tag === "circle" ? num("r") : num("ry");
    for (const [px, py] of [
      [cx - rx, cy - ry],
      [cx + rx, cy - ry],
      [cx - rx, cy + ry],
      [cx + rx, cy + ry],
    ]) {
      const p = applyMatrix(matrix, px, py);
      box = extendBox(box, p.x, p.y);
    }
  } else if (node.tag === "line") {
    for (const [px, py] of [
      [num("x1"), num("y1")],
      [num("x2"), num("y2")],
    ]) {
      const p = applyMatrix(matrix, px, py);
      box = extendBox(box, p.x, p.y);
    }
  } else if (node.tag === "polygon" || node.tag === "polyline") {
    const coords = (node.attrs.points ?? "")
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    for (let i = 0; i + 1 < coords.length; i += 2) {
      const p = applyMatrix(matrix, coords[i]!, coords[i + 1]!);
      box = extendBox(box, p.x, p.y);
    }
  } else if (node.tag === "path" && node.attrs.d) {
    box = pathBBox(node.attrs.d, matrix);
  }
  const strokeWidth = num("stroke-width");
  if (box && strokeWidth > 0) {
    const scale = Math.max(1, Math.hypot(matrix[0], matrix[1]));
    const pad = (strokeWidth * scale) / 2;
    return {
      minX: box.minX - pad,
      minY: box.minY - pad,
      maxX: box.maxX + pad,
      maxY: box.maxY + pad,
    };
  }
  return box;
}

function parseStyleRules(cssText: string): Map<string, Record<string, string>> {
  const rules = new Map<string, Record<string, string>>();
  for (const match of cssText.matchAll(/\.([a-zA-Z_][\w-]*)\s*\{([^}]*)\}/g)) {
    const decls: Record<string, string> = {};
    for (const prop of match[2].split(";")) {
      const colon = prop.indexOf(":");
      if (colon <= 0) continue;
      decls[prop.slice(0, colon).trim().toLowerCase()] = prop.slice(colon + 1).trim();
    }
    rules.set(match[1], decls);
  }
  return rules;
}

function resolveNodeStyles(
  node: SvgNode,
  inherited: Record<string, string>,
  classRules: Map<string, Record<string, string>>,
): Record<string, string> {
  const out = { ...inherited };
  for (const cls of (node.attrs.class ?? "").split(/\s+/).filter(Boolean)) {
    Object.assign(out, classRules.get(cls));
  }
  for (const [k, v] of Object.entries(node.attrs)) {
    if (k !== "style" && k !== "class" && k !== "id" && k !== "transform") {
      out[k.toLowerCase()] = v;
    }
  }
  for (const decl of (node.attrs.style ?? "").split(";")) {
    const colon = decl.indexOf(":");
    if (colon <= 0) continue;
    out[decl.slice(0, colon).trim().toLowerCase()] = decl.slice(colon + 1).trim();
  }
  return out;
}

function normalizeHexColor(raw: string | undefined, opacityFactor = 1): string {
  const val = (raw ?? "#000000").trim().toLowerCase();
  let hex = COLOR_HEX_MAP[val] ?? "#000000";
  if (/^#[0-9a-f]{6}$/i.test(val)) {
    hex = val;
  } else if (/^#[0-9a-f]{3}$/i.test(val)) {
    hex = `#${val[1]}${val[1]}${val[2]}${val[2]}${val[3]}${val[3]}`;
  } else {
    const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/.exec(
      val,
    );
    if (rgb) {
      const toHex = (n: number) =>
        Math.max(0, Math.min(255, Math.round(n)))
          .toString(16)
          .padStart(2, "0");
      hex = `#${toHex(Number(rgb[1]))}${toHex(Number(rgb[2]))}${toHex(Number(rgb[3]))}`;
      if (rgb[4] !== undefined) opacityFactor *= Math.max(0, Math.min(1, Number(rgb[4])));
    }
  }
  if (opacityFactor >= 0.999) return hex;
  const alphaByte = Math.max(0, Math.min(255, Math.round(opacityFactor * 255)))
    .toString(16)
    .padStart(2, "0");
  return `${hex}${alphaByte}`;
}

function extractTextRuns(node: SvgNode): { text: string; singleChildItalic: boolean } {
  const parts: string[] = [];
  const tspanChildren = node.children.filter(
    (c): c is SvgNode => typeof c !== "string" && c.tag === "tspan",
  );
  const singleChildItalic =
    tspanChildren.length === 1 && tspanChildren[0]?.attrs["font-style"] === "italic";
  let prevY: string | undefined = node.attrs.y;
  let seenTspan = false;

  for (const child of node.children) {
    if (typeof child === "string") {
      parts.push(decodeXmlEntities(child));
      continue;
    }
    if (child.tag === "tspan") {
      const dy = Number.parseFloat(child.attrs.dy ?? "");
      const hasNewLine =
        seenTspan &&
        ((Number.isFinite(dy) && dy > 0) || (child.attrs.y && child.attrs.y !== prevY));
      if (hasNewLine) parts.push("\n");
      parts.push(extractTextRuns(child).text);
      if (child.attrs.y) prevY = child.attrs.y;
      seenTspan = true;
    }
  }

  return {
    text: parts
      .join("")
      .replace(/[ \t]+\n/g, "\n")
      .trim(),
    singleChildItalic,
  };
}

function estimateTextWidth(text: string, fontSize: number, letterSpacing: number): number {
  const lines = text.split("\n");
  let maxW = fontSize;
  for (const line of lines) {
    let w = 0;
    for (const ch of line) {
      if (/\p{Script=Han}|[\u3000-\u303f\uff00-\uffef]/u.test(ch)) w += fontSize * 1.02;
      else if (/[A-ZMW]/.test(ch)) w += fontSize * 0.72;
      else if (ch === " ") w += fontSize * 0.34;
      else w += fontSize * 0.56;
    }
    w += Math.max(0, line.length - 1) * letterSpacing;
    if (w > maxW) maxW = w;
  }
  return Math.max(fontSize, Math.ceil(maxW + fontSize * 0.6));
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function toBBox01(
  bounds: { x: number; y: number; width: number; height: number },
  canvasSize: { width: number; height: number },
): LayerMetadata["bbox"] {
  const x = clamp01(bounds.x / canvasSize.width);
  const y = clamp01(bounds.y / canvasSize.height);
  const maxW = Math.max(0, 1 - x);
  const maxH = Math.max(0, 1 - y);
  return {
    x,
    y,
    w: Math.max(0, Math.min(maxW, bounds.width / canvasSize.width)),
    h: Math.max(0, Math.min(maxH, bounds.height / canvasSize.height)),
  };
}

function decodeDataImageUri(href: string | undefined): { buffer: Buffer; mime: string } | null {
  if (!href) return null;
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([\s\S]+)$/i.exec(href.trim());
  if (!match) return null;
  return {
    mime: match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase(),
    buffer: Buffer.from(match[2].replace(/\s+/g, ""), "base64"),
  };
}

export interface UnpackNb3SvgOptions {
  cutoutSubject?: (pngBytes: Buffer) => Promise<Buffer>;
  maxLayers?: number;
}

export async function unpackNanoBanana3EditableSvg(
  rawSvg: string,
  options: UnpackNb3SvgOptions = {},
): Promise<{
  canvasSize: { width: number; height: number };
  sanitizedSvg: string;
  layers: GenerateImageResult[];
}> {
  const sanitized = sanitizeServerSvgDocument(rawSvg);
  const canvasSize = { width: sanitized.width, height: sanitized.height };
  const svgNode = parseSvgTree(sanitized.svgText);

  const classRules = new Map<string, Record<string, string>>();
  const sharedDefsMarkup: string[] = [];
  const defsBitmapById = new Map<string, { node: SvgNode; groupTransform?: string }>();

  const collectDefs = (node: SvgNode, inGroupTransform?: string) => {
    for (const child of node.children) {
      if (typeof child === "string") continue;
      if (child.tag === "style") {
        for (const [cls, decl] of parseStyleRules(
          child.children.filter((c): c is string => typeof c === "string").join("\n"),
        )) {
          classRules.set(cls, decl);
        }
        sharedDefsMarkup.push(serializeSvgNode(child));
        continue;
      }
      if (
        child.tag === "lineargradient" ||
        child.tag === "radialgradient" ||
        child.tag === "clippath" ||
        child.tag === "mask" ||
        child.tag === "pattern"
      ) {
        sharedDefsMarkup.push(serializeSvgNode(child));
        continue;
      }
      if (child.tag === "image" && child.attrs.id) {
        defsBitmapById.set(child.attrs.id, { node: child, groupTransform: inGroupTransform });
        continue;
      }
      if (child.tag === "g") {
        const innerImages = child.children.filter(
          (c): c is SvgNode => typeof c !== "string" && c.tag === "image",
        );
        if (child.attrs.id && innerImages.length === 1) {
          defsBitmapById.set(child.attrs.id, {
            node: innerImages[0]!,
            groupTransform: child.attrs.transform,
          });
        } else {
          collectDefs(child, child.attrs.transform);
        }
      }
    }
  };

  for (const child of svgNode.children) {
    if (typeof child === "string") continue;
    if (child.tag === "defs") collectDefs(child);
    if (child.tag === "style") collectDefs({ tag: "defs", attrs: {}, children: [child] });
  }

  const layers: GenerateImageResult[] = [];
  let transparentCarrierCache: Buffer | null = null;
  const getTransparentCarrier = async () => {
    if (!transparentCarrierCache) {
      transparentCarrierCache = await sharp({
        create: { width: 1, height: 1, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
      })
        .png({ compressionLevel: 9 })
        .toBuffer();
    }
    return transparentCarrierCache;
  };

  let pendingVectors: Array<{ node: SvgNode; matrix: Matrix2D; box: BBox | null; name?: string }> =
    [];
  const flushVectors = (fallbackName?: string) => {
    if (pendingVectors.length === 0) return;
    let combinedBox: BBox | null = null;
    for (const item of pendingVectors) {
      combinedBox = mergeBoxes(combinedBox, item.box);
    }
    const minX = combinedBox ? Math.max(0, Math.floor(combinedBox.minX)) : 0;
    const minY = combinedBox ? Math.max(0, Math.floor(combinedBox.minY)) : 0;
    const maxX = combinedBox
      ? Math.min(canvasSize.width, Math.ceil(combinedBox.maxX))
      : canvasSize.width;
    const maxY = combinedBox
      ? Math.min(canvasSize.height, Math.ceil(combinedBox.maxY))
      : canvasSize.height;
    const w = Math.max(1, maxX - minX);
    const h = Math.max(1, maxY - minY);
    const defsBlock =
      sharedDefsMarkup.length > 0 ? `<defs>${sharedDefsMarkup.join("")}</defs>` : "";
    const content = pendingVectors
      .map(({ node, matrix }) => {
        const xml = serializeSvgNode(node);
        const isIdentity = matrix.every((v, idx) => Math.abs(v - IDENTITY_MATRIX[idx]!) < 1e-6);
        return isIdentity ? xml : `<g transform="matrix(${matrix.join(" ")})">${xml}</g>`;
      })
      .join("");
    const subSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${w} ${h}" width="${w}" height="${h}">${defsBlock}${content}</svg>`;
    const layerIndex = layers.length;
    const bounds = { x: minX, y: minY, width: w, height: h };
    const areaRatio = (w * h) / (canvasSize.width * canvasSize.height);
    const name = pendingVectors.find((v) => v.name)?.name ?? fallbackName ?? "Vector Layer";
    layers.push({
      imageData: Buffer.from(subSvg, "utf8"),
      mimeType: "image/svg+xml",
      width: Math.round(w),
      height: Math.round(h),
      durationMs: 0,
      layerMetadata: {
        layerType: layerIndex === 0 && areaRatio >= 0.85 ? "background" : "subject",
        layerIndex,
        zOrder: layerIndex,
        decompositionStrategy: "nb3-editable-svg",
        name,
        canvasSize,
        layoutBounds: bounds,
        bbox: toBBox01(bounds, canvasSize),
        editable: { kind: "svg", svgText: subSvg } satisfies EditableLayer,
      },
    });
    pendingVectors = [];
  };

  const emitBitmapLayer = async (
    imgNode: SvgNode,
    totalMatrix: Matrix2D,
    preferredName?: string,
  ) => {
    const href = imgNode.attrs.href ?? imgNode.attrs["xlink:href"];
    const decoded = decodeDataImageUri(href);
    if (!decoded) return;
    const imgX = Number.parseFloat(imgNode.attrs.x ?? "0") || 0;
    const imgY = Number.parseFloat(imgNode.attrs.y ?? "0") || 0;
    const imgW =
      Number.parseFloat(imgNode.attrs.width ?? String(canvasSize.width)) || canvasSize.width;
    const imgH =
      Number.parseFloat(imgNode.attrs.height ?? String(canvasSize.height)) || canvasSize.height;
    const p1 = applyMatrix(totalMatrix, imgX, imgY);
    const p2 = applyMatrix(totalMatrix, imgX + imgW, imgY + imgH);
    const dstX = Math.min(p1.x, p2.x);
    const dstY = Math.min(p1.y, p2.y);
    const dstW = Math.max(1, Math.abs(p2.x - p1.x));
    const dstH = Math.max(1, Math.abs(p2.y - p1.y));
    const layerId = imgNode.attrs.id ?? preferredName ?? "";
    const coversCanvas = (dstW * dstH) / (canvasSize.width * canvasSize.height) >= 0.85;
    const isBackground = layers.length === 0 && (/bg|background/i.test(layerId) || coversCanvas);

    if (isBackground) {
      const prepared = await prepareImage(decoded.buffer);
      const layerIndex = layers.length;
      const bounds = { x: dstX, y: dstY, width: dstW, height: dstH };
      layers.push({
        imageData: prepared.data,
        mimeType: prepared.mimeType,
        width: prepared.info.width,
        height: prepared.info.height,
        durationMs: 0,
        layerMetadata: {
          layerType: "background",
          layerIndex,
          zOrder: layerIndex,
          decompositionStrategy: "nb3-editable-svg",
          name: layerId || "Background",
          canvasSize,
          layoutBounds: bounds,
          bbox: toBBox01(bounds, canvasSize),
        },
      });
      return;
    }

    let subjectBytes = decoded.buffer;
    const stats = await sharp(subjectBytes).stats();
    if (stats.isOpaque && options.cutoutSubject) {
      try {
        const pngBytes = await sharp(subjectBytes).png().toBuffer();
        subjectBytes = await options.cutoutSubject(pngBytes);
      } catch (err) {
        console.warn("[nb3-svg-unpack] cutoutSubject failed, keeping original subject", err);
      }
    }
    const trimmed = await trimTransparentSubjectPng(subjectBytes);
    if (trimmed.emptyAlpha) return;

    const bounds = {
      x: dstX + trimmed.trimmedBbox.x * dstW,
      y: dstY + trimmed.trimmedBbox.y * dstH,
      width: Math.max(1, trimmed.trimmedBbox.w * dstW),
      height: Math.max(1, trimmed.trimmedBbox.h * dstH),
    };
    const layerIndex = layers.length;
    layers.push({
      imageData: trimmed.data,
      mimeType: "image/png",
      width: trimmed.info.width,
      height: trimmed.info.height,
      durationMs: 0,
      layerMetadata: {
        layerType: "subject",
        layerIndex,
        zOrder: layerIndex,
        decompositionStrategy: "nb3-editable-svg",
        name: layerId || "Subject",
        canvasSize,
        layoutBounds: bounds,
        bbox: toBBox01(bounds, canvasSize),
      },
    });
  };

  const emitTextLayer = async (
    textNode: SvgNode,
    matrix: Matrix2D,
    inheritedStyles: Record<string, string>,
  ) => {
    const { text, singleChildItalic } = extractTextRuns(textNode);
    if (!text) return;
    const styles = resolveNodeStyles(textNode, inheritedStyles, classRules);
    const scale = Math.max(0.01, Math.hypot(matrix[0], matrix[1]));
    const rawFontSize = Number.parseFloat(styles["font-size"] ?? "24") || 24;
    const fontSize = Math.max(1, Math.min(4096, Math.round(rawFontSize * scale * 100) / 100));
    const rawWeight = (styles["font-weight"] ?? "400").toLowerCase();
    const fontWeight = Math.max(
      100,
      Math.min(
        900,
        Math.round(
          rawWeight === "bold"
            ? 700
            : rawWeight === "normal"
              ? 400
              : Number.parseInt(rawWeight, 10) || 400,
        ),
      ),
    );
    const letterSpacing = Math.max(
      -100,
      Math.min(500, (Number.parseFloat(styles["letter-spacing"] ?? "0") || 0) * scale),
    );
    const fillOpacity =
      (Number.parseFloat(styles.opacity ?? "1") || 1) *
      (Number.parseFloat(styles["fill-opacity"] ?? "1") || 1);
    const color = normalizeHexColor(styles.fill, fillOpacity);
    const anchor = (styles["text-anchor"] ?? "start").toLowerCase();
    const textAlign = anchor === "middle" ? "center" : anchor === "end" ? "right" : "left";
    const alignX = anchor === "middle" ? "center" : anchor === "end" ? "flex-end" : "flex-start";
    const rawX = Number.parseFloat(textNode.attrs.x ?? "0") || 0;
    const rawY = Number.parseFloat(textNode.attrs.y ?? "0") || 0;
    const pt = applyMatrix(matrix, rawX, rawY);
    const boxW = Math.min(16384, estimateTextWidth(text, fontSize, letterSpacing));
    const lineCount = text.split("\n").length;
    const boxH = Math.min(16384, Math.max(1, Math.ceil(fontSize * 1.25 * lineCount)));
    const boxX =
      textAlign === "center" ? pt.x - boxW / 2 : textAlign === "right" ? pt.x - boxW : pt.x;
    const boxY = pt.y - fontSize * 0.84;
    const bounds = { x: boxX, y: boxY, width: boxW, height: boxH };
    const layerIndex = layers.length;

    layers.push({
      imageData: await getTransparentCarrier(),
      mimeType: "image/png",
      width: Math.round(boxW),
      height: Math.round(boxH),
      durationMs: 0,
      layerMetadata: {
        layerType: "subject",
        layerIndex,
        zOrder: layerIndex,
        decompositionStrategy: "nb3-editable-svg",
        name: textNode.attrs.id ?? text.slice(0, 24),
        textMode: "font",
        canvasSize,
        layoutBounds: bounds,
        bbox: toBBox01(bounds, canvasSize),
        editable: {
          kind: "text",
          text,
          fontFamily: (styles["font-family"] ?? "Inter, sans-serif").trim(),
          fontSize,
          fontWeight,
          color,
          lineHeight: 1.2,
          letterSpacing,
          textAlign,
          alignX,
          alignY: "flex-start",
          noWrap: lineCount === 1,
          uppercase: (styles["text-transform"] ?? "").toLowerCase() === "uppercase",
          underline: (styles["text-decoration"] ?? "").toLowerCase().includes("underline"),
          italic: styles["font-style"] === "italic" || singleChildItalic,
        },
      },
    });
  };

  const walk = async (
    node: SvgNode,
    matrix: Matrix2D,
    inheritedStyles: Record<string, string>,
    groupId?: string,
  ) => {
    for (const child of node.children) {
      if (typeof child === "string") continue;
      if (
        child.tag === "defs" ||
        child.tag === "style" ||
        child.tag === "title" ||
        child.tag === "desc" ||
        child.tag === "metadata"
      ) {
        continue;
      }

      if (options.maxLayers && layers.length >= options.maxLayers) {
        throw new Error("Editable artwork exceeds layer limit");
      }
      const childMatrix = parseTransformList(child.attrs.transform, matrix);
      const childStyles = resolveNodeStyles(child, inheritedStyles, classRules);

      if (child.tag === "g") {
        const nextGroupId = child.attrs.id || groupId;
        await walk(child, childMatrix, childStyles, nextGroupId);
        flushVectors(nextGroupId);
        continue;
      }

      if (VECTOR_TAGS.has(child.tag)) {
        pendingVectors.push({
          node: child,
          matrix: childMatrix,
          box: vectorNodeBBox(child, childMatrix),
          name: child.attrs.id ?? groupId,
        });
        continue;
      }

      if (child.tag === "use") {
        const refId = (child.attrs.href ?? child.attrs["xlink:href"] ?? "").replace(/^#/, "");
        const target = defsBitmapById.get(refId);
        const isFilterShadow = Boolean(child.attrs.filter?.includes("url(#"));
        if (target && isFilterShadow) {
          continue;
        }
        flushVectors(groupId);
        if (target) {
          const useMatrix = parseTransformList(
            `${child.attrs.x || child.attrs.y ? `translate(${child.attrs.x ?? 0}, ${child.attrs.y ?? 0}) ` : ""}${target.groupTransform ?? ""}`,
            childMatrix,
          );
          await emitBitmapLayer(target.node, useMatrix, child.attrs.id ?? refId ?? groupId);
        }
        continue;
      }

      if (child.tag === "image") {
        flushVectors(groupId);
        await emitBitmapLayer(child, childMatrix, child.attrs.id ?? groupId);
        continue;
      }

      if (child.tag === "text") {
        flushVectors(groupId);
        await emitTextLayer(child, childMatrix, inheritedStyles);
      }
    }
  };

  await walk(svgNode, IDENTITY_MATRIX, {});
  flushVectors();

  if (layers.length === 0) {
    const fullBounds = { x: 0, y: 0, width: canvasSize.width, height: canvasSize.height };
    layers.push({
      imageData: Buffer.from(sanitized.svgText, "utf8"),
      mimeType: "image/svg+xml",
      width: canvasSize.width,
      height: canvasSize.height,
      durationMs: 0,
      layerMetadata: {
        layerType: "background",
        layerIndex: 0,
        zOrder: 0,
        decompositionStrategy: "nb3-editable-svg",
        name: "Vector Layer",
        canvasSize,
        layoutBounds: fullBounds,
        bbox: { x: 0, y: 0, w: 1, h: 1 },
        editable: { kind: "svg", svgText: sanitized.svgText },
      },
    });
  }

  return { canvasSize, sanitizedSvg: sanitized.svgText, layers };
}
