import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  getNodeFlowVisibleFlowRect,
  NODE_FLOW_STACK_DROP_HINT_HEIGHT,
  NODE_FLOW_STACK_GALLERY_WIDTH,
  resolveNodeFlowStackDropHintPosition,
  resolveNodeFlowStackGalleryPosition,
} from "./node-flow-stack-gallery-layout.ts";

const VIEWPORT = { x: 0, y: 0, zoom: 1 };
const SIZE = { width: 1_200, height: 800 };
const GALLERY = { width: 320, height: 300 };

test("keeps the preferred bounds position when the gallery fits", () => {
  const result = resolveNodeFlowStackGalleryPosition({
    bounds: { x: 100, y: 120 },
    viewport: VIEWPORT,
    viewportSize: SIZE,
    gallery: GALLERY,
  });
  assert.deepEqual(result, { x: 100, y: 120, clampedX: false, clampedY: false });
});

test("clamps the gallery to the right edge when it would overflow", () => {
  const result = resolveNodeFlowStackGalleryPosition({
    bounds: { x: 1_100, y: 120 },
    viewport: VIEWPORT,
    viewportSize: SIZE,
    gallery: GALLERY,
  });
  // 1200 - 16 padding - 320 gallery width
  assert.equal(result.x, 864);
  assert.equal(result.y, 120);
  assert.equal(result.clampedX, true);
  assert.equal(result.clampedY, false);
});

test("clamps the gallery to the bottom edge when it would overflow", () => {
  const result = resolveNodeFlowStackGalleryPosition({
    bounds: { x: 100, y: 700 },
    viewport: VIEWPORT,
    viewportSize: SIZE,
    gallery: GALLERY,
  });
  assert.equal(result.x, 100);
  assert.equal(result.y, 484);
  assert.equal(result.clampedX, false);
  assert.equal(result.clampedY, true);
});

test("clamps both axes and applies the default padding", () => {
  const result = resolveNodeFlowStackGalleryPosition({
    bounds: { x: 1_500, y: 1_500 },
    viewport: VIEWPORT,
    viewportSize: SIZE,
    gallery: GALLERY,
  });
  assert.deepEqual(result, { x: 864, y: 484, clampedX: true, clampedY: true });
});

test("accepts a custom padding and normalizes invalid values", () => {
  const custom = resolveNodeFlowStackGalleryPosition({
    bounds: { x: 1_500, y: 1_500 },
    viewport: VIEWPORT,
    viewportSize: SIZE,
    gallery: GALLERY,
    padding: 40,
  });
  assert.deepEqual(custom, { x: 840, y: 460, clampedX: true, clampedY: true });

  for (const padding of [Number.NaN, Number.POSITIVE_INFINITY]) {
    const result = resolveNodeFlowStackGalleryPosition({
      bounds: { x: 1_500, y: 0 },
      viewport: VIEWPORT,
      viewportSize: SIZE,
      gallery: GALLERY,
      padding,
    });
    assert.equal(result.x, 864);
  }
  const negative = resolveNodeFlowStackGalleryPosition({
    bounds: { x: -100, y: 0 },
    viewport: VIEWPORT,
    viewportSize: SIZE,
    gallery: GALLERY,
    padding: -50,
  });
  assert.equal(negative.x, 0);
});

test("converts the viewport transform into flow-coordinate bounds", () => {
  const result = resolveNodeFlowStackGalleryPosition({
    bounds: { x: 380, y: 150 },
    viewport: { x: -200, y: -100, zoom: 0.5 },
    viewportSize: SIZE,
    gallery: GALLERY,
  });
  // Visible flow rect: left 400, top 200, right 2800, bottom 1800.
  assert.deepEqual(result, { x: 416, y: 216, clampedX: true, clampedY: true });
});

test("pins to the padding corner when the gallery is larger than the viewport", () => {
  const result = resolveNodeFlowStackGalleryPosition({
    bounds: { x: 0, y: 0 },
    viewport: VIEWPORT,
    viewportSize: { width: 200, height: 150 },
    gallery: GALLERY,
  });
  assert.deepEqual(result, { x: 16, y: 16, clampedX: true, clampedY: true });
});

test("falls back to the bounds anchor for invalid inputs", () => {
  for (const input of [
    { viewport: { x: 0, y: 0, zoom: 0 } },
    { viewport: { x: Number.NaN, y: 0, zoom: 1 } },
    { viewportSize: { width: 0, height: 800 } },
    { gallery: { width: -1, height: 300 } },
    { gallery: { width: 320, height: Number.NaN } },
  ]) {
    const result = resolveNodeFlowStackGalleryPosition({
      bounds: { x: 100, y: 120 },
      viewport: VIEWPORT,
      viewportSize: SIZE,
      gallery: GALLERY,
      ...input,
    });
    assert.deepEqual(result, { x: 100, y: 120, clampedX: false, clampedY: false });
  }
  const invalidBounds = resolveNodeFlowStackGalleryPosition({
    bounds: { x: Number.NaN, y: Number.POSITIVE_INFINITY },
    viewport: VIEWPORT,
    viewportSize: SIZE,
    gallery: GALLERY,
  });
  assert.deepEqual(invalidBounds, { x: 0, y: 0, clampedX: false, clampedY: false });
});

test("is deterministic and never mutates its input", () => {
  const input = {
    bounds: { x: 1_500, y: 1_500 },
    viewport: { x: -12, y: 8, zoom: 0.75 },
    viewportSize: SIZE,
    gallery: GALLERY,
  };
  const snapshot = structuredClone(input);
  assert.deepEqual(
    resolveNodeFlowStackGalleryPosition(input),
    resolveNodeFlowStackGalleryPosition(input),
  );
  assert.deepEqual(input, snapshot);
});

test("keeps the gallery width constant in sync with the stack card CSS", () => {
  const css = readFileSync(
    new URL("../components/node-flow/stack-cards.css", import.meta.url),
    "utf8",
  );
  const galleryRule = css.match(/\.nf-stack-gallery\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(galleryRule, new RegExp(`width:\\s*${NODE_FLOW_STACK_GALLERY_WIDTH}px`));
});

test("exposes the visible flow rectangle from the viewport transform", () => {
  assert.deepEqual(getNodeFlowVisibleFlowRect({ x: -200, y: -100, zoom: 0.5 }, SIZE), {
    left: 400,
    top: 200,
    right: 2_800,
    bottom: 1_800,
  });
  assert.equal(getNodeFlowVisibleFlowRect({ x: 0, y: 0, zoom: 0 }, SIZE), null);
  assert.equal(getNodeFlowVisibleFlowRect(VIEWPORT, { width: 0, height: 800 }), null);
});

test("places the drop hint below the anchor when there is room", () => {
  const result = resolveNodeFlowStackDropHintPosition({
    left: 100,
    top: 100,
    bottom: 213,
    hintHeight: 26,
    viewport: VIEWPORT,
    viewportSize: SIZE,
  });
  assert.deepEqual(result, { x: 100, y: 221, above: false });
});

test("flips the drop hint above an anchor near the bottom edge", () => {
  const result = resolveNodeFlowStackDropHintPosition({
    left: 100,
    top: 700,
    bottom: 813,
    hintHeight: 26,
    viewport: VIEWPORT,
    viewportSize: SIZE,
  });
  assert.deepEqual(result, { x: 100, y: 666, above: true });
});

test("pins the flipped hint to the top padding when space above is short", () => {
  const result = resolveNodeFlowStackDropHintPosition({
    left: 100,
    top: 30,
    bottom: 143,
    hintHeight: 26,
    viewport: VIEWPORT,
    viewportSize: { width: 1_200, height: 160 },
  });
  assert.deepEqual(result, { x: 100, y: 16, above: true });
});

test("falls back to below-anchor placement for an invalid viewport", () => {
  const result = resolveNodeFlowStackDropHintPosition({
    left: 100,
    top: 100,
    bottom: 213,
    hintHeight: 26,
    viewport: { x: 0, y: 0, zoom: 0 },
    viewportSize: SIZE,
  });
  assert.deepEqual(result, { x: 100, y: 221, above: false });
});

test("slides the drop hint left near the right edge", () => {
  const result = resolveNodeFlowStackDropHintPosition({
    left: 1_100,
    top: 100,
    bottom: 213,
    hintWidth: 200,
    viewport: VIEWPORT,
    viewportSize: SIZE,
  });
  // 1200 - 16 padding - 200 estimated width
  assert.deepEqual(result, { x: 984, y: 221, above: false });
});

test("pins a drop hint to the top padding when the anchor is above the viewport", () => {
  const result = resolveNodeFlowStackDropHintPosition({
    left: 100,
    top: -200,
    bottom: -87,
    viewport: VIEWPORT,
    viewportSize: SIZE,
  });
  assert.deepEqual(result, { x: 100, y: 16, above: false });
});

test("keeps the drop hint height constant in sync with the hint CSS", () => {
  const css = readFileSync(
    new URL("../components/node-flow/stack-cards.css", import.meta.url),
    "utf8",
  );
  const block = css.match(/\.nf-stack-drop-hint\s*\{([^}]*)\}/)?.[1] ?? "";
  const padding = block.match(/padding:\s*(\d+)px(?:\s+(\d+)px)?/);
  const lineHeight = block.match(/line-height:\s*(\d+)px/);
  const border = block.match(/border:\s*(\d+)px/);
  assert.ok(
    padding && lineHeight && border,
    "hint CSS block should declare padding/line-height/border",
  );
  const verticalPadding = Number(padding[1]);
  const computed = Number(lineHeight[1]) + verticalPadding * 2 + Number(border[1]) * 2;
  assert.equal(computed, NODE_FLOW_STACK_DROP_HINT_HEIGHT);
});
