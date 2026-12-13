import { getBrandFont } from "@repo/shared";
import {
  type Editor,
  renderPlaintextFromRichText,
  type TLImageShape,
  type TLShape,
  type TLTextShape,
} from "tldraw";
import { downloadBlob } from "@/lib/download-utils";
import type { SvgShape } from "@/lib/shapes/svg/svg-shape-util";
import { defaultTextLayout, getTextLayout, supportedWeight } from "@/lib/shapes/text/text-layout";
import { getVectorStyle, type VectorBoxShape } from "@/lib/shapes/vector-box";
import { applySvgColorOverrides } from "./svg-palette";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const RULE_CONTAINER_AT_RULES = new Set([
  "media",
  "supports",
  "layer",
  "container",
  "document",
  "scope",
]);

function rewriteFragmentIds(value: string, idMap: Map<string, string>): string {
  return value.replace(
    /url\(\s*(['"]?)#([A-Za-z_][\w:.-]*)\1\s*\)/g,
    (match, quote: string, id: string) => {
      const mapped = idMap.get(id);
      return mapped ? `url(${quote}#${mapped}${quote})` : match;
    },
  );
}

function rewriteCssStylesheetIds(css: string, idMap: Map<string, string>): string {
  const input = rewriteFragmentIds(css, idMap);
  let out = "";
  let i = 0;
  const stack: Array<"decl" | "rules" | "skip"> = [];
  let statementStart = true;
  let inAtPrelude = false;
  let currentAtName = "";

  const inBody = () => stack.some((mode) => mode === "decl" || mode === "skip");

  while (i < input.length) {
    const ch = input[i];
    if (ch === "/" && input[i + 1] === "*") {
      const end = input.indexOf("*/", i + 2);
      const next = end === -1 ? input.length : end + 2;
      out += input.slice(i, next);
      i = next;
      continue;
    }
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      while (j < input.length) {
        if (input[j] === "\\") {
          j += 2;
          continue;
        }
        if (input[j] === ch) {
          j++;
          break;
        }
        j++;
      }
      out += input.slice(i, j);
      statementStart = false;
      i = j;
      continue;
    }
    if (!inBody()) {
      if (statementStart && ch === "@") {
        const match = input.slice(i).match(/^@([a-zA-Z_-]+)/);
        inAtPrelude = true;
        currentAtName = match?.[1]?.toLowerCase() ?? "";
        statementStart = false;
        out += ch;
        i++;
        continue;
      }
      if (!inAtPrelude && ch === "#") {
        const match = input.slice(i).match(/^#((?:[A-Za-z0-9_-]|\\.)+)/);
        if (match && /^[A-Za-z_\\]/.test(match[1])) {
          const rawId = match[1].replace(/\\(.)/g, "$1");
          const mapped = idMap.get(rawId);
          const escapedMapped = mapped ? mapped.replace(/([^A-Za-z0-9_-])/g, "\\$1") : null;
          out += escapedMapped ? `#${escapedMapped}` : match[0];
          statementStart = false;
          i += match[0].length;
          continue;
        }
      }
      if (ch === ";") {
        out += ch;
        inAtPrelude = false;
        currentAtName = "";
        statementStart = true;
        i++;
        continue;
      }
      if (ch === "{") {
        out += ch;
        stack.push(
          inAtPrelude ? (RULE_CONTAINER_AT_RULES.has(currentAtName) ? "rules" : "skip") : "decl",
        );
        inAtPrelude = false;
        currentAtName = "";
        statementStart = true;
        i++;
        continue;
      }
      if (ch === "}") {
        out += ch;
        stack.pop();
        inAtPrelude = false;
        currentAtName = "";
        statementStart = true;
        i++;
        continue;
      }
      out += ch;
      if (!/\s/.test(ch)) statementStart = false;
      i++;
      continue;
    }

    if (ch === "{") {
      stack.push(stack[stack.length - 1] ?? "decl");
      out += ch;
      i++;
      continue;
    }
    if (ch === "}") {
      stack.pop();
      if (!inBody()) statementStart = true;
      out += ch;
      i++;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function embedNestedSvgShape(
  svgXml: string,
  namespacePrefix: string,
  box: { x: string; y: string; width: string; height: string },
): string {
  if (typeof DOMParser !== "undefined" && typeof XMLSerializer !== "undefined") {
    const doc = new DOMParser().parseFromString(svgXml, "image/svg+xml");
    const root = doc.documentElement;
    if (!doc.querySelector("parsererror") && root?.tagName.toLowerCase() === "svg") {
      root.setAttribute("x", box.x);
      root.setAttribute("y", box.y);
      root.setAttribute("width", box.width);
      root.setAttribute("height", box.height);

      const idMap = new Map<string, string>();
      const elements = [root, ...root.querySelectorAll("*")];
      for (const el of elements) {
        const id = el.getAttribute("id");
        if (!id) continue;
        const nextId = `${namespacePrefix}-${id}`;
        idMap.set(id, nextId);
        el.setAttribute("id", nextId);
      }

      if (idMap.size > 0) {
        for (const el of elements) {
          for (const attr of [...el.attributes]) {
            if (
              (attr.name === "href" || attr.name === "xlink:href") &&
              attr.value.startsWith("#")
            ) {
              const mapped = idMap.get(attr.value.slice(1));
              if (mapped) el.setAttribute(attr.name, `#${mapped}`);
            } else if (attr.value.includes("url(")) {
              el.setAttribute(attr.name, rewriteFragmentIds(attr.value, idMap));
            }
          }
          if (el.tagName.toLowerCase() === "style" && el.textContent) {
            el.textContent = rewriteCssStylesheetIds(el.textContent, idMap);
          }
        }
      }

      return new XMLSerializer().serializeToString(root);
    }
  }

  return svgXml.replace(/<svg\b([^>]*)>/i, (_match, rawAttrs: string) => {
    const stripped = rawAttrs.replace(/\s+(?:x|y|width|height)\s*=\s*(?:"[^"]*"|'[^']*')/gi, "");
    return `<svg${stripped} x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}">`;
  });
}

export function getEffectiveSvgText(shape: Pick<SvgShape, "props" | "meta">): string {
  const rawOverrides = shape.meta?.colorOverrides;
  const overrides =
    rawOverrides && typeof rawOverrides === "object" && !Array.isArray(rawOverrides)
      ? (rawOverrides as Record<string, string>)
      : undefined;
  return applySvgColorOverrides(shape.props.svgText, overrides);
}

function collectOrderedLeafShapes(editor: Editor, roots: TLShape[]): TLShape[] {
  const rootIds = new Set(roots.map((s) => s.id));
  return editor
    .getCurrentPageShapesSorted()
    .filter(
      (shape) =>
        shape.type !== "group" &&
        (rootIds.has(shape.id) ||
          editor.getShapeAncestors(shape.id).some((ancestor) => rootIds.has(ancestor.id))),
    );
}

function serializeTextShapeAsSvg(
  editor: Editor,
  shape: TLTextShape,
  ox: number,
  oy: number,
): string {
  const bounds = editor.getShapePageBounds(shape.id);
  const layout = getTextLayout(shape) ?? defaultTextLayout;
  const font = getBrandFont(layout.fontId);
  const fontFamily = font ? `${font.familyName}, sans-serif` : "Inter, PingFang SC, sans-serif";
  const scale = shape.props.scale ?? 1;
  const fontSize = Math.round(layout.fontSize * scale * 100) / 100;
  const fontWeight = supportedWeight(layout.fontId, layout.fontWeight);
  const textAlign = shape.props.textAlign;
  const xBase = (bounds?.x ?? shape.x) - ox;
  const yBase = (bounds?.y ?? shape.y) - oy;
  const boxW = bounds?.w ?? shape.props.w * scale;
  const boxH = bounds?.h ?? fontSize * layout.lineHeight;

  const textAnchor = textAlign === "middle" ? "middle" : textAlign === "end" ? "end" : "start";
  const anchorX =
    textAnchor === "middle" ? xBase + boxW / 2 : textAnchor === "end" ? xBase + boxW : xBase;

  const plain = renderPlaintextFromRichText(editor, shape.props.richText);
  const lines = (layout.uppercase ? plain.toUpperCase() : plain).split(/\r?\n/);
  const lineAdvance = fontSize * layout.lineHeight;
  const blockH = lines.length * lineAdvance;
  const startY =
    layout.verticalAlign === "middle"
      ? yBase + Math.max(0, (boxH - blockH) / 2) + fontSize * 0.85
      : layout.verticalAlign === "end"
        ? yBase + Math.max(0, boxH - blockH) + fontSize * 0.85
        : yBase + fontSize * 0.85;

  const opacityAttr = shape.opacity < 1 ? ` opacity="${shape.opacity.toFixed(2)}"` : "";
  const styleAttr = layout.italic ? ` font-style="italic"` : "";
  const spacingAttr = layout.letterSpacing
    ? ` letter-spacing="${(layout.letterSpacing * scale).toFixed(2)}"`
    : "";

  const tspans =
    lines.length > 1
      ? lines
          .map(
            (line, idx) =>
              `<tspan x="${anchorX.toFixed(1)}" dy="${idx === 0 ? "0" : lineAdvance.toFixed(1)}">${escapeXml(line)}</tspan>`,
          )
          .join("")
      : escapeXml(lines[0] ?? "");

  return `<text x="${anchorX.toFixed(1)}" y="${startY.toFixed(1)}" text-anchor="${textAnchor}" font-family="${escapeXml(fontFamily)}" font-size="${fontSize}" font-weight="${fontWeight}" fill="${escapeXml(layout.color)}"${styleAttr}${spacingAttr}${opacityAttr}>${tspans}</text>`;
}

/**
 * Serializes one SVG shape, layered group, or multi-shape selection into a clean
 * SVG document whose text layers remain editable `<text>` nodes in Figma/Illustrator.
 */
export function serializeShapesToEditableSvg(editor: Editor, selected: TLShape[]): string | null {
  if (selected.length === 0) return null;

  if (selected.length === 1 && selected[0].type === "svg") {
    return getEffectiveSvgText(selected[0] as SvgShape);
  }

  const leaves = collectOrderedLeafShapes(editor, selected);
  if (leaves.length === 0) return null;

  const boundsList = leaves
    .map((shape) => ({ shape, bounds: editor.getShapePageBounds(shape.id) }))
    .filter((entry): entry is { shape: TLShape; bounds: NonNullable<typeof entry.bounds> } =>
      Boolean(entry.bounds),
    );
  if (boundsList.length === 0) return null;

  const minX = Math.min(...boundsList.map((b) => b.bounds.x));
  const minY = Math.min(...boundsList.map((b) => b.bounds.y));
  const maxX = Math.max(...boundsList.map((b) => b.bounds.maxX));
  const maxY = Math.max(...boundsList.map((b) => b.bounds.maxY));
  const totalW = Math.max(1, Math.round(maxX - minX));
  const totalH = Math.max(1, Math.round(maxY - minY));

  const nodes: string[] = [];
  for (const { shape, bounds } of boundsList) {
    const relX = (bounds.x - minX).toFixed(1);
    const relY = (bounds.y - minY).toFixed(1);
    const w = bounds.w.toFixed(1);
    const h = bounds.h.toFixed(1);

    if (shape.type === "svg") {
      const svgXml = getEffectiveSvgText(shape as SvgShape).replace(/^<\?xml[^>]*>\s*/i, "");
      nodes.push(
        embedNestedSvgShape(svgXml, `s${nodes.length}`, {
          x: relX,
          y: relY,
          width: w,
          height: h,
        }),
      );
      continue;
    }

    if (shape.type === "text") {
      nodes.push(serializeTextShapeAsSvg(editor, shape as TLTextShape, minX, minY));
      continue;
    }

    if (shape.type === "vector-box") {
      const style = getVectorStyle(shape as VectorBoxShape);
      const strokeAttr =
        style.borderWidth > 0
          ? ` stroke="${escapeXml(style.borderColor)}" stroke-width="${style.borderWidth}"`
          : "";
      nodes.push(
        `<rect x="${relX}" y="${relY}" width="${w}" height="${h}" rx="${style.borderRadius}" fill="${escapeXml(style.color)}"${strokeAttr}/>`,
      );
      continue;
    }

    if (shape.type === "image") {
      const img = shape as TLImageShape;
      const asset = img.props.assetId ? editor.getAsset(img.props.assetId) : undefined;
      const src = asset && "src" in asset.props ? asset.props.src : null;
      if (typeof src === "string" && src.length > 0) {
        nodes.push(
          `<image x="${relX}" y="${relY}" width="${w}" height="${h}" href="${escapeXml(src)}" preserveAspectRatio="none"/>`,
        );
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">\n  ${nodes.join("\n  ")}\n</svg>`;
}

export async function copySvgToClipboard(svgText: string): Promise<void> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    throw new Error("Clipboard API unavailable");
  }
  await navigator.clipboard.writeText(svgText);
}

export function downloadSvgFile(svgText: string, fileName: string): void {
  const base = fileName.replace(/\.[^./\\]+$/, "") || "vector";
  const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
  downloadBlob(blob, `${base}.svg`);
}

export async function downloadSvgAsPng(
  svgText: string,
  width: number,
  height: number,
  fileName: string,
): Promise<void> {
  const scale = Math.max(1, Math.min(2, 2048 / Math.max(width, height, 1)));
  const outW = Math.max(1, Math.round(width * scale));
  const outH = Math.max(1, Math.round(height * scale));
  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;

  const img = new Image(); // cdn-image-ok: local in-memory data:image/svg+xml export
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Failed to rasterize SVG"));
    img.src = dataUri;
  });

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.drawImage(img, 0, 0, outW, outH);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encoding failed"))), "image/png");
  });
  const base = fileName.replace(/\.[^./\\]+$/, "") || "vector";
  downloadBlob(blob, `${base}.png`);
}
