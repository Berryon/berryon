import {
  BRAND_FONT_IDS,
  type PdpBoardDocument,
  type PdpBoardNode,
  type PdpBoardText,
  type PdpStyleLock,
} from "@repo/shared";
import {
  AssetRecordType,
  createShapeId,
  type Editor,
  type TLPageId,
  type TLShapeId,
  type TLShapePartial,
  toRichText,
} from "tldraw";
import { requestCanvasSave } from "@/lib/canvas-events";
import { sanitizeSerializableMeta } from "@/lib/generation-binding";
import { textLayoutSchema } from "@/lib/shapes/text/text-layout";

/**
 * Canvas import for a PDP pack board.
 *
 * The board document is renderer agnostic: image nodes, text nodes and decorative rect nodes.
 * This module maps them to tldraw image/text shapes one-to-one, reusing the same typography
 * tokens as the HTML preview so the canvas board reads the same as the pack preview.
 */

// TLAssetPartial is not re-exported by tldraw; derive it from the Editor method signature.
type TLAssetPartial = Parameters<Editor["createAssets"]>[0][number];

export type PdpBoardImageResolver = (src: string) => string;

export type BuildPdpBoardOptions = {
  resolveImageSrc: PdpBoardImageResolver;
  /** Board-space offset applied to every node. */
  origin?: { x: number; y: number };
  pageId?: TLPageId;
};

export type BuiltPdpBoard = {
  assets: TLAssetPartial[];
  shapes: TLShapePartial[];
  width: number;
  height: number;
};

const ALLOWED_IMAGE_PROTOCOLS = new Set(["https:", "http:", "data:"]);

function assertResolvableUrl(src: string) {
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    throw new Error(`PDP board image did not resolve to a URL: ${src}`);
  }
  if (!ALLOWED_IMAGE_PROTOCOLS.has(url.protocol)) {
    throw new Error(`PDP board image must be http(s) or data, got ${url.protocol}`);
  }
}

function mimeTypeFor(src: string) {
  const ext = src.split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  return "image/webp";
}

function brandFontId(value: string): (typeof BRAND_FONT_IDS)[number] {
  return (BRAND_FONT_IDS as readonly string[]).includes(value)
    ? (value as (typeof BRAND_FONT_IDS)[number])
    : "inter";
}

/** Plain-text height estimate. tldraw recomputes the real height from richText and width. */
export function estimateTextHeight(
  text: string,
  width: number,
  fontSize: number,
  lineHeight: number,
  letterSpacing = 0,
) {
  const perChar = Math.max(1, fontSize * 0.55 + letterSpacing);
  const perLine = Math.max(1, Math.floor(width / perChar));
  const lines = Math.max(1, Math.ceil(text.length / perLine));
  return lines * fontSize * lineHeight;
}

/** Copy typography mirrors the HTML preview, including the compact scale for detail tiles. */
export function copyTypography(
  kind: PdpBoardText["kind"],
  smallTile: boolean,
  styleLock: PdpStyleLock,
): {
  fontId: (typeof BRAND_FONT_IDS)[number];
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  letterSpacing: number;
  uppercase: boolean;
  opacity: number;
} {
  const headline = brandFontId(styleLock.typePair.headlineFont);
  const body = brandFontId(styleLock.typePair.bodyFont);
  switch (kind) {
    case "headline":
      return {
        fontId: headline,
        fontSize: smallTile ? 22 : 30,
        fontWeight: styleLock.typePair.headlineWeight,
        lineHeight: 1.06,
        letterSpacing: smallTile ? -0.3 : -0.5,
        uppercase: false,
        opacity: 1,
      };
    case "subhead":
      return {
        fontId: body,
        fontSize: smallTile ? 12.5 : 14,
        fontWeight: 400,
        lineHeight: 1.45,
        letterSpacing: 0,
        uppercase: false,
        opacity: 0.72,
      };
    case "body":
      return {
        fontId: body,
        fontSize: smallTile ? 12 : 13.5,
        fontWeight: 400,
        lineHeight: 1.5,
        letterSpacing: 0,
        uppercase: false,
        opacity: 0.72,
      };
    case "bullet":
      return {
        fontId: body,
        fontSize: smallTile ? 11.5 : 13,
        fontWeight: 400,
        lineHeight: 1.4,
        letterSpacing: 0,
        uppercase: false,
        opacity: 0.78,
      };
    case "spec":
    case "row":
      return {
        fontId: body,
        fontSize: smallTile ? 11 : 12.5,
        fontWeight: 400,
        lineHeight: 1.6,
        letterSpacing: 0,
        uppercase: false,
        opacity: 0.8,
      };
    case "step":
      return {
        fontId: body,
        fontSize: smallTile ? 11.5 : 13,
        fontWeight: 400,
        lineHeight: 1.5,
        letterSpacing: 0,
        uppercase: false,
        opacity: 0.82,
      };
    case "caption": {
      const fontSize = smallTile ? 11 : 13;
      return {
        fontId: body,
        fontSize,
        fontWeight: 500,
        lineHeight: 1.4,
        letterSpacing: Number((fontSize * 0.14).toFixed(2)),
        uppercase: true,
        opacity: 0.62,
      };
    }
  }
}

function textLayout(input: {
  fontId: (typeof BRAND_FONT_IDS)[number];
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  letterSpacing: number;
  uppercase: boolean;
  color: string;
}) {
  return textLayoutSchema.parse({
    fontId: input.fontId,
    fontSize: input.fontSize,
    fontWeight: input.fontWeight,
    lineHeight: input.lineHeight,
    letterSpacing: input.letterSpacing,
    uppercase: input.uppercase,
    color: input.color,
    noWrap: false,
    verticalAlign: "start",
  });
}

function textShape(input: {
  id: TLShapeId;
  pageId?: TLPageId;
  x: number;
  y: number;
  w: number;
  text: string;
  align: "start" | "middle" | "end";
  styleLock: PdpStyleLock;
  fontId: (typeof BRAND_FONT_IDS)[number];
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  letterSpacing: number;
  uppercase: boolean;
  color: string;
  opacity: number;
  packId: string;
  nodeId: string;
  source: "board" | "overlay";
}): TLShapePartial {
  return {
    id: input.id,
    type: "text",
    ...(input.pageId ? { parentId: input.pageId } : {}),
    x: input.x,
    y: input.y,
    opacity: input.opacity,
    props: {
      richText: toRichText(input.text),
      w: Math.max(16, Math.round(input.w)),
      autoSize: false,
      scale: 1,
      textAlign: input.align,
    },
    meta: sanitizeSerializableMeta({
      source: "pdp-pack",
      pdpPack: { packId: input.packId, nodeId: input.nodeId, layer: input.source },
      textLayout: textLayout({
        fontId: input.fontId,
        fontSize: input.fontSize,
        fontWeight: input.fontWeight,
        lineHeight: input.lineHeight,
        letterSpacing: input.letterSpacing,
        uppercase: input.uppercase,
        color: input.color,
      }),
    }),
  };
}

function rectangleSlot(input: {
  node: Extract<PdpBoardNode, { type: "image" }>;
  padding: number;
  items: PdpBoardText[];
  smallTile: boolean;
  styleLock: PdpStyleLock;
}) {
  const { node, padding, items, smallTile, styleLock } = input;
  const zone = node.overlay?.zone ?? "bottom";
  // Side columns stay just under half the tile: wide enough for spec rows to sit on one line,
  // narrow enough to clear a spout that reaches back across the frame.
  const sideFraction = 0.46;
  const width =
    zone === "left" || zone === "right"
      ? Math.max(80, Math.round(node.w * sideFraction) - padding * 2)
      : Math.max(80, Math.round(node.w) - padding * 2);

  const measured = items.map((item) => {
    const type = copyTypography(item.kind, smallTile, styleLock);
    return {
      item,
      type,
      height: estimateTextHeight(
        item.text,
        width,
        type.fontSize,
        type.lineHeight,
        type.letterSpacing,
      ),
    };
  });
  const gap = 10;
  const total =
    measured.reduce((sum, entry) => sum + entry.height, 0) + gap * (measured.length - 1);

  let x = node.x + padding;
  let y = node.y + padding;
  if (zone === "bottom") y = node.y + node.h - padding - total;
  else if (zone === "top") y = node.y + padding;
  else if (zone === "left") y = node.y + (node.h - total) / 2;
  else {
    x = node.x + node.w - padding - width;
    y = node.y + (node.h - total) / 2;
  }

  return measured.map((entry, index) => {
    const itemY = y + measured.slice(0, index).reduce((sum, prev) => sum + prev.height + gap, 0);
    return { ...entry, x, y: itemY, width };
  });
}

function textNodeAlign(node: Extract<PdpBoardNode, { type: "text" }>) {
  return node.align === "center" ? ("middle" as const) : ("start" as const);
}

function overlayShapeId(board: PdpBoardDocument, imageId: string, index: number) {
  const id = `${imageId}-text-${index}`;
  const prefix = board.nodes.some((node) => node.id === id) ? "pdpOverlay" : "pdp";
  return createShapeId(`${prefix}-${board.packId}-${id}`);
}

/**
 * Build tldraw assets and shapes for a board without touching an editor. Pure so the layout
 * can be tested and the same result can be previewed before import.
 */
export function buildPdpBoardShapes(
  board: PdpBoardDocument,
  options: BuildPdpBoardOptions,
): BuiltPdpBoard {
  const assets: TLAssetPartial[] = [];
  const shapes: TLShapePartial[] = [];
  const origin = options.origin ?? { x: 0, y: 0 };
  const pageId = options.pageId;
  const styleLock = board.styleLock;

  for (const node of board.nodes) {
    if (node.type === "rect") continue; // decorative palette chips only
    if (node.type === "text") {
      // Chip labels annotate the skipped swatches; keep them off the canvas board.
      if (node.id.startsWith("chip-label-")) continue;
      const align = textNodeAlign(node);
      shapes.push(
        textShape({
          id: createShapeId(`pdp-${board.packId}-${node.id}`),
          ...(pageId ? { pageId } : {}),
          x: node.x + origin.x,
          y: node.y + origin.y,
          w: node.w,
          text: node.text,
          align,
          styleLock,
          fontId:
            node.font === "headline"
              ? brandFontId(styleLock.typePair.headlineFont)
              : brandFontId(styleLock.typePair.bodyFont),
          fontSize: node.size,
          fontWeight: node.weight,
          lineHeight: node.lineHeight,
          letterSpacing: node.letterSpacing ?? 0,
          uppercase: node.uppercase ?? false,
          color: node.color,
          opacity: node.opacity ?? 1,
          packId: board.packId,
          nodeId: node.id,
          source: "board",
        }),
      );
      continue;
    }

    const resolved = options.resolveImageSrc(node.src);
    assertResolvableUrl(resolved);
    const assetId = AssetRecordType.createId();
    assets.push({
      id: assetId,
      type: "image",
      typeName: "asset",
      props: {
        name: node.src.split("/").pop() ?? node.src,
        src: resolved,
        w: node.w,
        h: node.h,
        mimeType: mimeTypeFor(node.src),
        isAnimated: false,
      },
      meta: {},
    });
    shapes.push({
      id: createShapeId(`pdp-${board.packId}-${node.id}`),
      type: "image",
      ...(pageId ? { parentId: pageId } : {}),
      x: node.x + origin.x,
      y: node.y + origin.y,
      props: { assetId, w: node.w, h: node.h },
      meta: sanitizeSerializableMeta({
        source: "pdp-pack",
        pdpPack: { packId: board.packId, nodeId: node.id, layer: "image" },
      }),
    });

    if (!node.overlay || node.overlay.items.length === 0) continue;
    const smallTile = node.w < 400;
    const placed = rectangleSlot({
      node,
      padding: node.overlay.padding,
      items: node.overlay.items,
      smallTile,
      styleLock,
    });
    placed.forEach((entry, index) => {
      shapes.push(
        textShape({
          id: overlayShapeId(board, node.id, index),
          ...(pageId ? { pageId } : {}),
          x: entry.x + origin.x,
          y: entry.y + origin.y,
          w: entry.width,
          text: entry.item.text,
          align: "start",
          styleLock,
          fontId: entry.type.fontId,
          fontSize: entry.type.fontSize,
          fontWeight: entry.type.fontWeight,
          lineHeight: entry.type.lineHeight,
          letterSpacing: entry.type.letterSpacing,
          uppercase: entry.type.uppercase,
          color: styleLock.palette.ink,
          opacity: entry.type.opacity,
          packId: board.packId,
          nodeId: `${node.id}-${entry.item.kind}-${index}`,
          source: "overlay",
        }),
      );
    });
  }

  return { assets, shapes, width: board.width, height: board.height };
}

export type ApplyPdpBoardResult = {
  shapeIds: TLShapeId[];
  assetCount: number;
};

/**
 * Insert a board into the current canvas page. Assets are created before shapes so an image
 * never renders against a missing asset; the caller gets the new shape ids for selection.
 */
export function applyPdpBoardToCanvas(
  editor: Editor,
  board: PdpBoardDocument,
  options: Omit<BuildPdpBoardOptions, "pageId"> & { pageId?: TLPageId },
): ApplyPdpBoardResult {
  if (editor.getIsReadonly()) throw new Error("Canvas is read-only");
  const pageId = options.pageId ?? editor.getCurrentPageId();
  const built = buildPdpBoardShapes(board, { ...options, pageId });
  if (editor.getPageShapeIds(pageId).size + built.shapes.length > editor.options.maxShapesPerPage) {
    throw new Error("Not enough room for the board on this canvas page");
  }

  editor.createAssets(built.assets);
  for (const shape of built.shapes) editor.createShape(shape);
  const shapeIds = built.shapes.map((shape) => shape.id as TLShapeId);

  // tldraw computes real text height from the rendered font, which can exceed the estimate the
  // builder used for stacking. Lift any overlay group that grew past its image instead of letting
  // it cross into the product.
  for (const node of board.nodes) {
    if (node.type !== "image" || !node.overlay || node.overlay.items.length === 0) continue;
    const imageBounds = editor.getShapePageBounds(createShapeId(`pdp-${board.packId}-${node.id}`));
    if (!imageBounds) continue;
    const groupIds = node.overlay.items.map((_, index) => overlayShapeId(board, node.id, index));
    let bottom = Number.NEGATIVE_INFINITY;
    for (const id of groupIds) {
      const bounds = editor.getShapePageBounds(id);
      if (bounds) bottom = Math.max(bottom, bounds.maxY);
    }
    const overflow = bottom - (imageBounds.maxY - 12);
    if (overflow > 0) {
      for (const id of groupIds) {
        editor.updateShape({ id, type: "text", y: (editor.getShape(id)?.y ?? 0) - overflow });
      }
    }
  }

  editor.setSelectedShapes(shapeIds);
  requestCanvasSave();
  return { shapeIds, assetCount: built.assets.length };
}
