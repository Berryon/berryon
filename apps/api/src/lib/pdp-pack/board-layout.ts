import {
  BRAND_FONTS,
  type PdpPackDefinition,
  type PdpPackSlot,
  type PdpStyleLock,
} from "@repo/shared";

/**
 * Board layout for a PDP pack.
 *
 * The board is a plain document of positioned image, text and rect nodes. It is renderer
 * agnostic: the HTML preview here is one renderer, and the canvas app can map the same nodes
 * to tldraw image/text shapes without re-deriving any layout.
 */

const BOARD_WIDTH = 2720;
const MARGIN = 64;
const HERO_SIZE = 470;
const HERO_GAP = 28;
const DETAIL_WIDTH = 340;
const DETAIL_HEIGHT = 510;
const DETAIL_GAP = 26;

export type BoardTextKind =
  | "headline"
  | "subhead"
  | "body"
  | "bullet"
  | "spec"
  | "step"
  | "row"
  | "caption";

export type BoardText = {
  kind: BoardTextKind;
  text: string;
  emphasis?: boolean;
};

export type BoardNode =
  | {
      type: "image";
      id: string;
      x: number;
      y: number;
      w: number;
      h: number;
      src: string;
      radius: number;
      overlay?: { zone: "top" | "bottom" | "left" | "right"; padding: number; items: BoardText[] };
    }
  | {
      type: "text";
      id: string;
      x: number;
      y: number;
      w: number;
      text: string;
      font: "headline" | "body" | "mono";
      size: number;
      weight: number;
      color: string;
      opacity?: number;
      lineHeight: number;
      letterSpacing?: number;
      uppercase?: boolean;
      align?: "left" | "center";
    }
  | {
      type: "rect";
      id: string;
      x: number;
      y: number;
      w: number;
      h: number;
      fill: string;
      radius: number;
      opacity?: number;
    };

export type BoardDocument = {
  version: 1;
  packId: string;
  width: number;
  height: number;
  styleLock: PdpStyleLock;
  nodes: BoardNode[];
};

/** Turn declared copy fields into typed text items, keeping their authored order. */
export function copyItems(slot: PdpPackSlot): BoardText[] {
  return slot.copyFields.map((field) => {
    if (field.key === "headline") return { kind: "headline", text: field.value };
    if (field.key === "subhead") return { kind: "subhead", text: field.value };
    if (field.key.startsWith("bullet-")) return { kind: "bullet", text: field.value };
    if (field.key.startsWith("spec-")) return { kind: "spec", text: field.value };
    if (field.key.startsWith("step-")) return { kind: "step", text: field.value };
    if (field.key.startsWith("row-")) return { kind: "row", text: field.value };
    if (field.key === "capacity") return { kind: "caption", text: field.value };
    return { kind: "body", text: field.value };
  });
}

export function buildBoardDocument(
  pack: PdpPackDefinition,
  resolved: Map<string, { src: string; candidate: number; score?: number }>,
): BoardDocument {
  const nodes: BoardNode[] = [];
  const { styleLock } = pack;
  const ink = styleLock.palette.ink;

  nodes.push({
    type: "text",
    id: "board-title",
    x: MARGIN,
    y: 44,
    w: 1500,
    text: pack.product.name,
    font: "headline",
    size: 58,
    weight: styleLock.typePair.headlineWeight,
    color: ink,
    lineHeight: 1.05,
    letterSpacing: -1.2,
  });
  nodes.push({
    type: "text",
    id: "board-subtitle",
    x: MARGIN,
    y: 118,
    w: 1500,
    text: `${pack.styleLock.name} · ${pack.slots.length} slots · ${pack.product.channels.join(" / ")}`,
    font: "body",
    size: 20,
    weight: 400,
    color: ink,
    opacity: 0.6,
    lineHeight: 1.4,
  });

  const chips = Object.entries(styleLock.palette);
  chips.forEach(([name, hex], index) => {
    const chipX = BOARD_WIDTH - MARGIN - chips.length * 96 + index * 96;
    nodes.push({
      type: "rect",
      id: `chip-${name}`,
      x: chipX,
      y: 52,
      w: 36,
      h: 36,
      fill: hex,
      radius: 8,
    });
    nodes.push({
      type: "text",
      id: `chip-label-${name}`,
      x: chipX,
      y: 94,
      w: 84,
      text: `${name} ${hex}`,
      font: "mono",
      size: 11,
      weight: 500,
      color: ink,
      opacity: 0.55,
      lineHeight: 1.4,
    });
  });

  const heroSlots = pack.slots.filter((slot) => slot.aspect === "1:1");
  const detailSlots = pack.slots.filter((slot) => slot.aspect === "2:3");

  const heroRowWidth = heroSlots.length * HERO_SIZE + (heroSlots.length - 1) * HERO_GAP;
  const heroStartX = (BOARD_WIDTH - heroRowWidth) / 2;
  const heroTop = 196;

  nodes.push({
    type: "text",
    id: "hero-label",
    x: heroStartX,
    y: heroTop - 34,
    w: 800,
    text: `GALLERY · ${heroSlots.length} HERO`,
    font: "mono",
    size: 12,
    weight: 600,
    color: ink,
    opacity: 0.5,
    lineHeight: 1.2,
  });

  const detailTop = heroTop + HERO_SIZE + 92;
  const detailRowWidth = detailSlots.length * DETAIL_WIDTH + (detailSlots.length - 1) * DETAIL_GAP;
  const detailStartX = (BOARD_WIDTH - detailRowWidth) / 2;

  nodes.push({
    type: "text",
    id: "detail-label",
    x: detailStartX,
    y: detailTop - 34,
    w: 800,
    text: `PDP DETAIL · ${detailSlots.length} BLOCKS`,
    font: "mono",
    size: 12,
    weight: 600,
    color: ink,
    opacity: 0.5,
    lineHeight: 1.2,
  });

  const place = (
    slots: PdpPackSlot[],
    startX: number,
    top: number,
    w: number,
    h: number,
    gap: number,
  ) => {
    slots.forEach((slot, index) => {
      const x = startX + index * (w + gap);
      const entry = resolved.get(slot.id);
      if (!entry) throw new Error(`No resolved candidate for ${slot.id}`);
      const items = copyItems(slot);
      nodes.push({
        type: "image",
        id: `image-${slot.id}`,
        x,
        y: top,
        w,
        h,
        src: entry.src,
        radius: styleLock.radius.imagePx,
        ...(slot.textZone === "none" || items.length === 0
          ? {}
          : { overlay: { zone: slot.textZone, padding: w > 400 ? 30 : 24, items } }),
      });
      nodes.push({
        type: "text",
        id: `caption-${slot.id}`,
        x,
        y: top + h + 12,
        w,
        text: `${slot.id} · ${slot.role.replace("hero-", "").replace("detail-", "")}${entry.score === undefined ? "" : ` · ${entry.score}/100`}`,
        font: "mono",
        size: 11,
        weight: 500,
        color: ink,
        opacity: 0.45,
        lineHeight: 1.3,
      });
    });
  };

  place(heroSlots, heroStartX, heroTop, HERO_SIZE, HERO_SIZE, HERO_GAP);
  place(detailSlots, detailStartX, detailTop, DETAIL_WIDTH, DETAIL_HEIGHT, DETAIL_GAP);

  const height = detailTop + DETAIL_HEIGHT + 110;
  nodes.push({
    type: "text",
    id: "board-footer",
    x: MARGIN,
    y: height - 52,
    w: 2000,
    text: `Every price, spec and claim on this board is an editable text layer read from the pack's copy table — the images contain no rendered text.`,
    font: "body",
    size: 14,
    weight: 400,
    color: ink,
    opacity: 0.45,
    lineHeight: 1.4,
  });

  return { version: 1, packId: pack.id, width: BOARD_WIDTH, height, styleLock, nodes };
}

function fontFaceCss() {
  return BRAND_FONTS.filter((font) => ["playfair-display", "inter"].includes(font.id))
    .map(
      (font) =>
        `@font-face{font-family:"${font.cssFamily}";src:url("${font.url}") format("woff2");font-weight:${font.weight};font-display:swap;}`,
    )
    .join("\n");
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderItems(items: BoardText[]) {
  return items
    .map((item) => {
      if (item.kind === "step") {
        const match = item.text.match(/^(\d{1,2})\s+(.*)$/);
        if (match) {
          return `<div class="copy copy-step"><span class="step-num">${escapeHtml(match[1])}</span>${escapeHtml(match[2])}</div>`;
        }
      }
      return `<div class="copy copy-${item.kind}">${escapeHtml(item.text)}</div>`;
    })
    .join("");
}

function renderNode(node: BoardNode, inlineImages: Map<string, string> | null) {
  const base = `position:absolute;left:${node.x}px;top:${node.y}px;`;
  if (node.type === "rect") {
    return `<div style="${base}width:${node.w}px;height:${node.h}px;background:${node.fill};border-radius:${node.radius}px;opacity:${node.opacity ?? 1}"></div>`;
  }
  if (node.type === "text") {
    const family =
      node.font === "mono" ? "ui-monospace, SFMono-Regular, Menlo, monospace" : "var(--body)";
    const headline = node.font === "headline" ? "var(--headline)" : family;
    return `<div class="board-text" contenteditable="true" spellcheck="false" style="${base}width:${node.w}px;font-family:${headline};font-size:${node.size}px;font-weight:${node.weight};color:${node.color};opacity:${node.opacity ?? 1};line-height:${node.lineHeight};letter-spacing:${node.letterSpacing ?? 0}px;text-transform:${node.uppercase ? "uppercase" : "none"};text-align:${node.align ?? "left"}">${escapeHtml(node.text)}</div>`;
  }
  const src = inlineImages?.get(node.src) ?? node.src;
  const overlay = node.overlay
    ? `<div class="overlay overlay-${node.overlay.zone}" style="padding:${node.overlay.padding}px">${renderItems(node.overlay.items)}</div>`
    : "";
  return `<figure class="tile${node.w < 400 ? " tile-sm" : ""}" style="${base}width:${node.w}px;height:${node.h}px;border-radius:${node.radius}px"><img src="${src}" alt="" loading="lazy" />${overlay}</figure>`;
}

export function renderBoardHtml(doc: BoardDocument, inlineImages: Map<string, string> | null) {
  const { styleLock } = doc;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(doc.packId)} · PDP Pack board</title>
<style>
${fontFaceCss()}
:root{
  --headline:"${BRAND_FONTS.find((font) => font.id === styleLock.typePair.headlineFont)?.cssFamily ?? "Georgia"}",Georgia,serif;
  --body:"${BRAND_FONTS.find((font) => font.id === styleLock.typePair.bodyFont)?.cssFamily ?? "Helvetica Neue"}",Helvetica,sans-serif;
  --bg:${styleLock.palette.background};
  --ink:${styleLock.palette.ink};
  --accent:${styleLock.palette.accent};
  --surface:${styleLock.palette.surface};
}
*{box-sizing:border-box}
html,body{margin:0;background:#d9d4ca}
body{display:flex;justify-content:center;padding:40px 24px 72px}
.board{position:relative;width:${doc.width}px;height:${doc.height}px;background:var(--bg);box-shadow:0 24px 80px rgba(0,0,0,.18);overflow:hidden;font-family:var(--body);color:var(--ink)}
.tile{margin:0;position:absolute;overflow:hidden;background:var(--surface)}
.tile img{width:100%;height:100%;object-fit:cover;display:block}
.overlay{position:absolute;display:flex;flex-direction:column;gap:10px;justify-content:flex-end}
.overlay-bottom{left:0;right:0;bottom:0;background:linear-gradient(to top,var(--bg) 0%,color-mix(in srgb,var(--bg) 92%,transparent) 46%,transparent 100%)}
.overlay-top{left:0;right:0;top:0;background:linear-gradient(to bottom,var(--bg) 0%,color-mix(in srgb,var(--bg) 92%,transparent) 46%,transparent 100%);justify-content:flex-start}
.overlay-left{left:0;top:0;bottom:0;width:50%;background:linear-gradient(to right,var(--bg) 0%,color-mix(in srgb,var(--bg) 97%,transparent) 58%,color-mix(in srgb,var(--bg) 70%,transparent) 78%,transparent 100%);justify-content:center}
.overlay-right{right:0;top:0;bottom:0;width:50%;background:linear-gradient(to left,var(--bg) 0%,color-mix(in srgb,var(--bg) 97%,transparent) 58%,color-mix(in srgb,var(--bg) 70%,transparent) 78%,transparent 100%);justify-content:center;text-align:left}
.copy{color:var(--ink)}
.copy-headline{font-family:var(--headline);font-size:30px;font-weight:${styleLock.typePair.headlineWeight};line-height:1.06;letter-spacing:-.5px}
.copy-subhead{font-size:14px;line-height:1.45;opacity:.72;max-width:92%}
.copy-body{font-size:13.5px;line-height:1.5;opacity:.72}
.copy-bullet{font-size:13px;line-height:1.4;opacity:.78;padding-left:16px;position:relative}
.copy-bullet:before{content:"";position:absolute;left:0;top:7px;width:8px;height:1.5px;background:var(--accent)}
.copy-spec,.copy-row{font-size:12.5px;line-height:1.6;opacity:.8;border-top:1px solid color-mix(in srgb,var(--ink) 12%,transparent);padding-top:5px}
.copy-step{font-size:13px;line-height:1.5;opacity:.82;padding-left:2px;display:flex;gap:8px;align-items:baseline}
.step-num{font-family:var(--headline);color:var(--accent);font-weight:600;font-size:1.1em}
.copy-caption{font-size:13px;letter-spacing:.14em;text-transform:uppercase;opacity:.62}
.tile-sm .copy-headline{font-size:22px;letter-spacing:-.3px}
.tile-sm .copy-subhead{font-size:12.5px}
.tile-sm .copy-body{font-size:12px}
.tile-sm .copy-bullet{font-size:11.5px;padding-left:14px}
.tile-sm .copy-spec,.tile-sm .copy-row{font-size:11px;line-height:1.55}
.tile-sm .copy-step{font-size:11.5px}
.tile-sm .copy-caption{font-size:11px;letter-spacing:.12em}
.board-text{outline:none}
.board-text:focus{outline:1.5px dashed color-mix(in srgb,var(--accent) 70%,transparent);outline-offset:4px;border-radius:4px}
</style>
</head>
<body>
<div class="board">
${doc.nodes.map((node) => renderNode(node, inlineImages)).join("\n")}
</div>
</body>
</html>
`;
}
