import assert from "node:assert/strict";
import test from "node:test";
import { NANO_BANANA_3_INPAINT_MAX_PIXELS } from "@repo/shared";
import type { TLImageShape } from "tldraw";
import { getImageEditRegion } from "@/lib/image-crop-utils";
import { normalizeImagePoint } from "./annotation-edit-utils";
import {
  buildObjectExtractPrompt,
  buildObjectRecolorPrompt,
  canUseMaskedTextEdit,
  collectChangedTextBboxes,
  computeAnchoredPillPosition,
  drawBoxesOnMaskContext,
  getEffectiveTextEdits,
  getExportMaskCanvasDimensions,
  getStudioMaskCapability,
  hasPaintedMaskStrokes,
  mapAssetRectToDisplay,
  mapDisplayPointToAsset,
  mapDisplayRectToAsset,
  mapDisplayStrokesToAsset,
  normalizeHexColor,
  padObjectBboxForShadow,
  padTextBbox,
  renderMaskStrokesToContext,
  resolvePromptObjectLabel,
  type StudioImageCrop,
  type StudioMaskStroke,
  type StudioTextRow,
} from "./studio-mask-utils";

test("padObjectBboxForShadow expands ~12% horizontal/top and ~18% downward clamped to [0,1]", () => {
  const padded = padObjectBboxForShadow({ x: 0.2, y: 0.3, width: 0.4, height: 0.2 });
  assert.ok(Math.abs(padded.x - (0.2 - 0.048)) < 1e-6);
  assert.ok(Math.abs(padded.y - (0.3 - 0.024)) < 1e-6);
  assert.ok(Math.abs(padded.w - (0.4 + 0.096)) < 1e-6);
  assert.ok(Math.abs(padded.h - (0.2 + 0.024 + 0.036)) < 1e-6);

  const clamped = padObjectBboxForShadow({ x: 0.01, y: 0.9, width: 0.98, height: 0.09 });
  assert.equal(clamped.x, 0);
  assert.ok(clamped.x + clamped.w <= 1);
  assert.ok(clamped.y + clamped.h <= 1);
});

test("padTextBbox pads symmetrically and clamps inside unit bounds", () => {
  const padded = padTextBbox({ x: 0.1, y: 0.2, w: 0.5, h: 0.1 });
  assert.ok(padded.x < 0.1);
  assert.ok(padded.y < 0.2);
  assert.ok(padded.w > 0.5);
  assert.ok(padded.h > 0.1);
});

test("normalizeHexColor validates 6-digit hex codes with or without #", () => {
  assert.equal(normalizeHexColor("#2563eb"), "#2563EB");
  assert.equal(normalizeHexColor("a1b2c3"), "#A1B2C3");
  assert.equal(normalizeHexColor(" #fff "), null);
  assert.equal(normalizeHexColor("#GGGGGG"), null);
});

test("prompt helpers use canonical English fallback and include exact normalized bbox in extract prompt", () => {
  assert.equal(resolvePromptObjectLabel(""), "the selected foreground object");
  assert.equal(resolvePromptObjectLabel("选中区域"), "the selected foreground object");
  assert.equal(resolvePromptObjectLabel("ceramic mug"), "ceramic mug");

  const recolor = buildObjectRecolorPrompt("leather handbag", "#2563EB");
  assert.match(recolor, /leather handbag/);
  assert.match(recolor, /#2563EB/);
  assert.match(recolor, /preserving original material/i);

  const extractFallback = buildObjectExtractPrompt("选中区域", {
    x: 0.1,
    y: 0.2,
    width: 0.3,
    height: 0.4,
  });
  assert.doesNotMatch(extractFallback, /选中区域/);
  assert.match(extractFallback, /the selected foreground object/);
  assert.match(extractFallback, /\[0\.100, 0\.200, 0\.400, 0\.600\]/);
  assert.match(extractFallback, /transparent background/i);
});

test("crop coordinate mapping transforms display <-> asset coordinates accurately", () => {
  const crop: StudioImageCrop = {
    topLeft: { x: 0.2, y: 0.25 },
    bottomRight: { x: 0.7, y: 0.75 },
  };

  const mappedPt = mapDisplayPointToAsset({ x: 0.5, y: 0.5 }, crop);
  assert.ok(Math.abs(mappedPt.x - 0.45) < 1e-6);
  assert.ok(Math.abs(mappedPt.y - 0.5) < 1e-6);

  const mappedRect = mapDisplayRectToAsset({ x: 0.2, y: 0.2, w: 0.4, h: 0.4 }, crop);
  assert.ok(Math.abs(mappedRect.x - 0.3) < 1e-6);
  assert.ok(Math.abs(mappedRect.y - 0.35) < 1e-6);
  assert.ok(Math.abs(mappedRect.w - 0.2) < 1e-6);
  assert.ok(Math.abs(mappedRect.h - 0.2) < 1e-6);

  // Round-trip back to display space
  const backToDisplay = mapAssetRectToDisplay(mappedRect, crop);
  assert.ok(backToDisplay);
  assert.ok(Math.abs(backToDisplay.x - 0.2) < 1e-6);
  assert.ok(Math.abs(backToDisplay.y - 0.2) < 1e-6);
  assert.ok(Math.abs(backToDisplay.w - 0.4) < 1e-6);
  assert.ok(Math.abs(backToDisplay.h - 0.4) < 1e-6);

  // Rect completely outside crop returns null
  assert.equal(mapAssetRectToDisplay({ x: 0.8, y: 0.8, w: 0.1, h: 0.1 }, crop), null);

  // Strokes remap points and scale brush size proportionally
  const strokes = mapDisplayStrokesToAsset(
    [{ mode: "paint", sizeNormalized: 0.1, points: [{ x: 0.5, y: 0.5 }] }],
    crop,
  );
  assert.ok(Math.abs(strokes[0].sizeNormalized - 0.05) < 1e-6);
  assert.ok(Math.abs(strokes[0].points[0].x - 0.45) < 1e-6);

  // Non-square 1600x900 cropped to centered 900x900 square keeps identical pixel width (1.0x)
  const widescreenToSquareCrop: StudioImageCrop = {
    topLeft: { x: 0.21875, y: 0 },
    bottomRight: { x: 0.78125, y: 1 },
  };
  const wideStrokes = mapDisplayStrokesToAsset(
    [{ mode: "paint", sizeNormalized: 0.06, points: [{ x: 0.5, y: 0.5 }] }],
    widescreenToSquareCrop,
    { width: 1600, height: 900 },
  );
  assert.ok(Math.abs(wideStrokes[0].sizeNormalized - 0.06) < 1e-6);
});

test("mask export canvas dimensions clamp 4K/8K inputs to <= 4.19MP and report capability flags", () => {
  const clamped8k = getExportMaskCanvasDimensions(7680, 4320);
  assert.ok(clamped8k.width * clamped8k.height <= NANO_BANANA_3_INPAINT_MAX_PIXELS);
  assert.ok(Math.abs(clamped8k.width / clamped8k.height - 16 / 9) < 0.02);

  const okCap = getStudioMaskCapability(1920, 1080);
  assert.equal(okCap.aspectRatioValid, true);
  assert.equal(okCap.isDownscaledTo2k, false);

  const bigCap = getStudioMaskCapability(4096, 4096);
  assert.equal(bigCap.aspectRatioValid, true);
  assert.equal(bigCap.isDownscaledTo2k, true);
  assert.equal(bigCap.clampedDimensions.width, 2048);
  assert.equal(bigCap.clampedDimensions.height, 2048);

  const extremeCap = getStudioMaskCapability(2000, 100);
  assert.equal(extremeCap.aspectRatioValid, false);
});

test("canUseMaskedTextEdit requires all modified/deleted lines to have valid bboxes and no new lines", () => {
  const locatedRows: StudioTextRow[] = [
    { id: "1", original: "SALE", value: "NEW", bbox: { x: 0.1, y: 0.1, w: 0.3, h: 0.1 } },
    { id: "2", original: "50% OFF", value: "50% OFF", bbox: { x: 0.1, y: 0.3, w: 0.3, h: 0.1 } },
  ];
  assert.equal(canUseMaskedTextEdit(locatedRows), true);
  assert.equal(collectChangedTextBboxes(locatedRows).length, 1);

  const deletedRow: StudioTextRow[] = [
    {
      id: "1",
      original: "SALE",
      value: "SALE",
      deleted: true,
      bbox: { x: 0.1, y: 0.1, w: 0.3, h: 0.1 },
    },
  ];
  assert.equal(canUseMaskedTextEdit(deletedRow), true);
  assert.deepEqual(getEffectiveTextEdits(deletedRow), [{ original: "SALE", replacement: "" }]);

  const addedLine: StudioTextRow[] = [
    ...locatedRows,
    { id: "3", original: "", value: "LIMITED TIME" },
  ];
  assert.equal(canUseMaskedTextEdit(addedLine), false);

  const missingBbox: StudioTextRow[] = [{ id: "1", original: "SALE", value: "NEW" }];
  assert.equal(canUseMaskedTextEdit(missingBbox), false);

  const unchanged: StudioTextRow[] = [
    { id: "1", original: "SALE", value: "SALE", bbox: { x: 0.1, y: 0.1, w: 0.3, h: 0.1 } },
  ];
  assert.equal(canUseMaskedTextEdit(unchanged), false);
});

test("drawBoxesOnMaskContext fills black background and white padded rectangles", () => {
  const ops: Array<{ fillStyle: string; rect: number[] }> = [];
  const ctx = {
    fillStyle: "",
    fillRect(x: number, y: number, w: number, h: number) {
      ops.push({ fillStyle: this.fillStyle, rect: [x, y, w, h] });
    },
  };
  drawBoxesOnMaskContext(ctx, [{ x: 0.25, y: 0.5, w: 0.5, h: 0.25 }], 1000, 800);
  assert.deepEqual(ops, [
    { fillStyle: "#000000", rect: [0, 0, 1000, 800] },
    { fillStyle: "#ffffff", rect: [250, 400, 500, 200] },
  ]);
});

test("renderMaskStrokesToContext draws normalized strokes in export and preview modes", () => {
  const strokes: StudioMaskStroke[] = [
    { mode: "paint", sizeNormalized: 0.1, points: [{ x: 0.5, y: 0.5 }] },
    {
      mode: "erase",
      sizeNormalized: 0.05,
      points: [
        { x: 0.2, y: 0.2 },
        { x: 0.8, y: 0.8 },
      ],
    },
  ];
  assert.equal(hasPaintedMaskStrokes(strokes), true);
  assert.equal(hasPaintedMaskStrokes([strokes[1]]), false);

  const calls: string[] = [];
  const makeCtx = () => ({
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 0,
    lineCap: "butt" as CanvasLineCap,
    lineJoin: "miter" as CanvasLineJoin,
    globalCompositeOperation: "source-over" as GlobalCompositeOperation,
    save() {
      calls.push("save");
    },
    restore() {
      calls.push("restore");
    },
    clearRect() {
      calls.push("clearRect");
    },
    fillRect() {
      calls.push(`fillRect:${this.fillStyle}`);
    },
    beginPath() {},
    moveTo(x: number, y: number) {
      calls.push(`moveTo:${x},${y}`);
    },
    lineTo(x: number, y: number) {
      calls.push(`lineTo:${x},${y}`);
    },
    stroke() {
      calls.push(`stroke:${this.strokeStyle}:${this.globalCompositeOperation}:${this.lineWidth}`);
    },
    arc(x: number, y: number, r: number) {
      calls.push(`arc:${x},${y},${r}`);
    },
    fill() {
      calls.push(`fill:${this.fillStyle}:${this.globalCompositeOperation}`);
    },
  });

  renderMaskStrokesToContext(makeCtx(), strokes, 1000, 500, "export");
  assert.ok(calls.includes("fillRect:#000000"));
  assert.ok(calls.includes("arc:500,250,25"));
  assert.ok(calls.includes("fill:#ffffff:source-over"));
  assert.ok(calls.includes("stroke:#000000:source-over:25"));

  calls.length = 0;
  renderMaskStrokesToContext(makeCtx(), strokes, 1000, 500, "preview");
  assert.ok(calls.includes("clearRect"));
  assert.ok(calls.includes("stroke:#000000:destination-out:25"));
});

test("computeAnchoredPillPosition clamps inside editing viewport", () => {
  const pos = computeAnchoredPillPosition(
    { x: 0.8, y: 0.85, width: 0.15, height: 0.1 },
    { x: 100, y: 100, w: 600, h: 400 },
    { x: 0, y: 0, w: 800, h: 600 },
    { width: 320, height: 48 },
  );
  assert.ok(pos.left >= 12);
  assert.ok(pos.left + 320 <= 800 - 12);
  assert.ok(pos.top >= 64);
  assert.ok(pos.top + 48 <= 600 - 12);
});

test("mask export finds the same source feature after menu flips and an asymmetric crop", () => {
  const dims = { width: 400, height: 200 };
  const output = getExportMaskCanvasDimensions(dims.width, dims.height);
  const crop = { topLeft: { x: 0.05, y: 0.1 }, bottomRight: { x: 0.55, y: 0.6 } };
  for (const [flipX, flipY] of [
    [true, false],
    [false, true],
    [true, true],
    [false, false],
  ]) {
    for (const cropped of [false, true]) {
      const region = getImageEditRegion({
        props: { crop: cropped ? crop : null },
        meta: { flipX, flipY },
      } as unknown as TLImageShape);
      const bounds = { x: 55, y: 70, w: cropped ? 200 : 400, h: cropped ? 100 : 200 };
      // Source pixel (45, 35) is at (25, 15) within the cropped viewport.
      const x = cropped ? 25 : 45;
      const y = cropped ? 15 : 35;
      const click = normalizeImagePoint(
        {
          x: bounds.x + (flipX ? bounds.w - x : x),
          y: bounds.y + (flipY ? bounds.h - y : y),
        },
        bounds,
      );
      const strokes = mapDisplayStrokesToAsset(
        [
          { mode: "paint", sizeNormalized: 0.06, points: [click] },
          { mode: "erase", sizeNormalized: 0.03, points: [click] },
        ],
        region,
        dims,
      );
      const draw: unknown[] = [];
      const ctx = {
        fillStyle: "",
        save() {},
        restore() {},
        beginPath() {},
        fill() {},
        fillRect() {},
        arc(x: number, y: number, r: number) {
          draw.push([
            this.fillStyle,
            Math.round((x * dims.width) / output.width),
            Math.round((y * dims.height) / output.height),
            Number(((r * dims.height) / output.height).toFixed(4)),
          ]);
        },
      };
      renderMaskStrokesToContext(
        ctx as unknown as CanvasRenderingContext2D,
        strokes,
        output.width,
        output.height,
        "export",
      );
      assert.deepEqual(draw, [
        ["#ffffff", 45, 35, cropped ? 3 : 6],
        ["#000000", 45, 35, cropped ? 1.5 : 3],
      ]);
      const rect = { x: 0.2, y: 0.1, w: 0.3, h: 0.4 };
      const projected = mapAssetRectToDisplay(mapDisplayRectToAsset(rect, region), region);
      assert.ok(projected);
      for (const key of ["x", "y", "w", "h"] as const) {
        assert.ok(Math.abs(projected[key] - rect[key]) < 1e-6);
      }
    }
  }
});
