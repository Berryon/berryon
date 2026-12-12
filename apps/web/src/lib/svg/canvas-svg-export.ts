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
      const inner = svgXml.replace(
        /<svg\b([^>]*)>/i,
        `<svg$1 x="${relX}" y="${relY}" width="${w}" height="${h}">`,
      );
      nodes.push(inner);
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
