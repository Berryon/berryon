const ALLOWED_SVG_TAGS = new Set([
  "svg",
  "g",
  "defs",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "mask",
  "filter",
  "feGaussianBlur",
  "feOffset",
  "feColorMatrix",
  "feFlood",
  "feComposite",
  "feMerge",
  "feMergeNode",
  "feBlend",
  "style",
  "use",
  "image",
]);

const ALLOWED_SVG_TAGS_LOWER = new Set([...ALLOWED_SVG_TAGS].map((t) => t.toLowerCase()));

const ALLOWED_ATTRS = new Set([
  "id",
  "class",
  "viewBox",
  "viewbox",
  "width",
  "height",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "dx",
  "dy",
  "d",
  "points",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-dashoffset",
  "opacity",
  "stop-color",
  "stop-opacity",
  "offset",
  "color-interpolation",
  "color-interpolation-filters",
  "spreadMethod",
  "spreadmethod",
  "fx",
  "fy",
  "fr",
  "shape-rendering",
  "vector-effect",
  "gradientUnits",
  "gradientunits",
  "gradientTransform",
  "gradienttransform",
  "filterUnits",
  "filterunits",
  "transform",
  "preserveAspectRatio",
  "preserveaspectratio",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "letter-spacing",
  "line-height",
  "text-anchor",
  "dominant-baseline",
  "text-rendering",
  "writing-mode",
  "text-decoration",
  "style",
  "href",
  "xlink:href",
  "clip-path",
  "clip-rule",
  "mask",
  "filter",
  "in",
  "in2",
  "result",
  "stdDeviation",
  "stddeviation",
  "type",
  "values",
  "flood-color",
  "flood-opacity",
  "operator",
  "mode",
  "pointer-events",
  "xmlns",
  "xmlns:xlink",
  "version",
]);

const DATA_IMAGE_URI_RE = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const EXTERNAL_CSS_URL_RE = /@import|url\s*\(\s*["']?\s*(?:https?:|javascript:|data:text)/gi;

export interface SanitizedSvgResult {
  svgText: string;
  width: number;
  height: number;
}

function parseLength(raw: string | null): number | null {
  if (!raw) return null;
  const match = raw.trim().match(/^([0-9]+(?:\.[0-9]+)?)(?:px)?$/i);
  if (!match) return null;
  const value = Number.parseFloat(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function parseViewBoxDimensions(viewBox: string | null): { width: number; height: number } | null {
  if (!viewBox) return null;
  const parts = viewBox
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [, , w, h] = parts;
  return w > 0 && h > 0 ? { width: w, height: h } : null;
}

function isSafeAttributeValue(tagLower: string, attrLower: string, value: string): boolean {
  const trimmed = value.trim();
  if (/javascript:/i.test(trimmed) || /data:text\/html/i.test(trimmed)) return false;
  if (attrLower === "href" || attrLower === "xlink:href") {
    if (tagLower === "image") {
      return DATA_IMAGE_URI_RE.test(trimmed);
    }
    return trimmed.startsWith("#");
  }
  if (attrLower === "style") {
    if (/expression\s*\(|javascript:|https?:\/\//i.test(trimmed)) return false;
  }
  if (
    (attrLower === "fill" ||
      attrLower === "stroke" ||
      attrLower === "filter" ||
      attrLower === "clip-path" ||
      attrLower === "mask") &&
    /url\s*\(/i.test(trimmed) &&
    !/^url\(\s*(['"]?)#[A-Za-z_][\w:.-]*\1\s*\)$/.test(trimmed)
  ) {
    return false;
  }
  return true;
}

function sanitizeElement(el: Element) {
  for (const attr of [...el.attributes]) {
    const attrName = attr.name;
    const attrLower = attrName.toLowerCase();
    if (attrLower.startsWith("on")) {
      el.removeAttribute(attrName);
      continue;
    }
    const isNs = attrName.startsWith("xmlns");
    if (!isNs && !ALLOWED_ATTRS.has(attrName) && !ALLOWED_ATTRS.has(attrLower)) {
      el.removeAttribute(attrName);
      continue;
    }
    if (!isSafeAttributeValue(el.tagName.toLowerCase(), attrLower, attr.value)) {
      el.removeAttribute(attrName);
    }
  }

  const tagLower = el.tagName.toLowerCase();
  if (tagLower === "style") {
    el.textContent = (el.textContent ?? "").replace(EXTERNAL_CSS_URL_RE, "/* stripped */");
    return;
  }

  for (const child of [...el.children]) {
    const childLower = child.tagName.toLowerCase();
    if (!ALLOWED_SVG_TAGS_LOWER.has(childLower)) {
      child.remove();
      continue;
    }
    sanitizeElement(child);
  }
}

/**
 * Parses and sanitizes an untrusted SVG string against a strict element/attribute allowlist.
 * Returns normalized XML plus natural dimensions, or `null` if invalid XML or not an `<svg>`.
 */
export function sanitizeSvgDocument(rawSvg: string): SanitizedSvgResult | null {
  const trimmed = rawSvg.trim();
  if (!trimmed.includes("<svg")) return null;
  if (typeof DOMParser === "undefined" || typeof XMLSerializer === "undefined") return null;

  const decodedNewlines = trimmed.replace(/&#x0*A;|&#10;/gi, "\n");
  const parser = new DOMParser();
  const doc = parser.parseFromString(decodedNewlines, "image/svg+xml");
  if (doc.querySelector("parsererror")) return null;

  const root = doc.documentElement;
  if (root?.tagName.toLowerCase() !== "svg") return null;

  sanitizeElement(root);
  if (!root.getAttribute("xmlns")) {
    root.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  }

  const vbDims = parseViewBoxDimensions(root.getAttribute("viewBox"));
  const attrW = parseLength(root.getAttribute("width"));
  const attrH = parseLength(root.getAttribute("height"));
  const width = attrW ?? vbDims?.width ?? 512;
  const height = attrH ?? vbDims?.height ?? 512;

  if (!root.getAttribute("viewBox")) {
    root.setAttribute("viewBox", `0 0 ${width} ${height}`);
  }

  const svgText = new XMLSerializer().serializeToString(root);
  return { svgText, width, height };
}
