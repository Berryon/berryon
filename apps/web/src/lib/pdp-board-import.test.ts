import assert from "node:assert/strict";
import { test } from "node:test";
import type { PdpBoardDocument } from "@repo/shared";
import { buildPdpBoardShapes, copyTypography, estimateTextHeight } from "./pdp-board-import";

const styleLock = {
  name: "Warm Sand Studio",
  palette: {
    background: "#F7F4EF",
    surface: "#EDE7DC",
    ink: "#2D2D2D",
    accent: "#B08350",
    secondary: "#8A9B8E",
  },
  temperature: "warm" as const,
  typePair: {
    headlineFont: "playfair-display",
    bodyFont: "inter",
    headlineWeight: 600,
    tracking: "tight" as const,
  },
  background: { kind: "paper" as const, note: "paper" },
  light: { direction: "left" as const, quality: "soft" as const, note: "window" },
  radius: { cardPx: 20, imagePx: 28 },
  iconStroke: 1.5,
};

function board(overrides: Partial<PdpBoardDocument> = {}): PdpBoardDocument {
  return {
    version: 1,
    packId: "test-pack",
    width: 1000,
    height: 1000,
    styleLock,
    nodes: [
      {
        type: "image",
        id: "detail-benefit",
        x: 100,
        y: 100,
        w: 400,
        h: 600,
        src: "slots/detail-benefit/c1.webp",
        radius: 28,
        overlay: {
          zone: "left",
          padding: 24,
          items: [
            { kind: "headline", text: "Even extraction" },
            { kind: "bullet", text: "Raised ribs hold the filter" },
          ],
        },
      },
      {
        type: "text",
        id: "caption",
        x: 100,
        y: 720,
        w: 400,
        text: "detail-benefit · benefit",
        font: "mono",
        size: 11,
        weight: 500,
        color: "#2D2D2D",
        opacity: 0.45,
        lineHeight: 1.3,
      },
      {
        type: "rect",
        id: "chip",
        x: 800,
        y: 40,
        w: 36,
        h: 36,
        fill: "#B08350",
        radius: 8,
      },
    ],
    ...overrides,
  };
}

const resolve = (src: string) => `https://img.berryon.ai/${src}`;

test("builds one image shape and one text shape per copy field", () => {
  const built = buildPdpBoardShapes(board(), { resolveImageSrc: resolve });
  const images = built.shapes.filter((shape) => shape.type === "image");
  const texts = built.shapes.filter((shape) => shape.type === "text");
  assert.equal(images.length, 1);
  // two overlay items + one board caption
  assert.equal(texts.length, 3);
  assert.equal(built.assets.length, 1);
  const asset = built.assets[0];
  assert.ok(asset);
  assert.equal(
    (asset.props as { src: string }).src,
    "https://img.berryon.ai/slots/detail-benefit/c1.webp",
  );
});

test("skips decorative rect nodes without dropping content", () => {
  const built = buildPdpBoardShapes(board(), { resolveImageSrc: resolve });
  assert.equal(
    built.shapes.some((shape) => String(shape.id).includes("chip")),
    false,
  );
});

test("applies the origin offset to every shape", () => {
  const base = buildPdpBoardShapes(board(), { resolveImageSrc: resolve });
  const shifted = buildPdpBoardShapes(board(), {
    resolveImageSrc: resolve,
    origin: { x: 500, y: 200 },
  });
  const baseImage = base.shapes.find((shape) => shape.type === "image");
  const shiftedImage = shifted.shapes.find((shape) => shape.type === "image");
  assert.equal(shiftedImage?.x, (baseImage?.x ?? 0) + 500);
  assert.equal(shiftedImage?.y, (baseImage?.y ?? 0) + 200);
});

test("places left-zone copy inside the image, not off it", () => {
  const built = buildPdpBoardShapes(board(), { resolveImageSrc: resolve });
  const overlay = built.shapes.filter((shape) => shape.type === "text" && shape.meta?.pdpPack);
  const headline = overlay.find((shape) => {
    const pack = shape.meta?.pdpPack as { nodeId?: string } | undefined;
    return pack?.nodeId?.startsWith("detail-benefit-headline") ?? false;
  });
  assert.ok(headline);
  assert.equal(headline.x, 100 + 24);
  assert.ok((headline.y ?? 0) >= 100);
  assert.ok((headline.y ?? 0) < 100 + 600);
});

test("bottom-zone copy anchors to the lower edge", () => {
  const doc = board({
    nodes: [
      {
        type: "image",
        id: "hero-scale",
        x: 0,
        y: 0,
        w: 400,
        h: 400,
        src: "slots/hero-scale/c1.webp",
        radius: 28,
        overlay: { zone: "bottom", padding: 20, items: [{ kind: "caption", text: "300 ml" }] },
      },
    ],
  });
  const built = buildPdpBoardShapes(doc, { resolveImageSrc: resolve });
  const text = built.shapes.find((shape) => shape.type === "text");
  assert.ok(text);
  assert.ok((text.y ?? 0) > 300);
  assert.equal(text.x, 20);
});

test("uses the style lock fonts and colors for text layers", () => {
  const built = buildPdpBoardShapes(board(), { resolveImageSrc: resolve });
  const headline = built.shapes.find((shape) => {
    if (shape.type !== "text") return false;
    const pack = shape.meta?.pdpPack as { nodeId?: string } | undefined;
    return pack?.nodeId?.startsWith("detail-benefit-headline") ?? false;
  });
  assert.ok(headline);
  const layout = (headline.meta as { textLayout: { fontId: string; color: string } }).textLayout;
  assert.equal(layout.fontId, "playfair-display");
  assert.equal(layout.color, "#2D2D2D");
});

test("rejects image sources that are not http(s) or data URLs", () => {
  assert.throws(
    () => buildPdpBoardShapes(board(), { resolveImageSrc: (src) => `/${src}` }),
    /did not resolve to a URL/,
  );
  assert.throws(
    () => buildPdpBoardShapes(board(), { resolveImageSrc: () => "file:///tmp/x.webp" }),
    /must be http\(s\) or data/,
  );
  assert.throws(
    () => buildPdpBoardShapes(board(), { resolveImageSrc: () => "not-a-url" }),
    /did not resolve to a URL/,
  );
});

test("copies typography scale between hero and detail tiles", () => {
  const hero = copyTypography("headline", false, styleLock);
  const detail = copyTypography("headline", true, styleLock);
  assert.equal(hero.fontSize, 30);
  assert.equal(detail.fontSize, 22);
  assert.equal(hero.fontWeight, 600);
  assert.equal(copyTypography("caption", true, styleLock).uppercase, true);
});

test("text height grows with wrapping", () => {
  const short = estimateTextHeight("Short", 200, 14, 1.4);
  const long = estimateTextHeight(
    "A much longer line that has to wrap several times",
    120,
    14,
    1.4,
  );
  assert.ok(long > short);
  assert.equal(short, 14 * 1.4);
});
