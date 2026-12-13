import assert from "node:assert/strict";
import test from "node:test";
import type { ImageAnnotation } from "./annotation-edit-types";
import { mapDisplayAnnotationsToAsset } from "./annotation-edit-utils";
import {
  buildAnnotationGuideCommands,
  renderAnnotationGuideFile,
} from "./annotation-guide-renderer";

const annotations: ImageAnnotation[] = [
  {
    id: "area-1",
    kind: "area",
    label: "Area 1",
    color: "#8b5cf6",
    colorName: "violet",
    rect: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 },
  },
  {
    id: "point-1",
    kind: "point",
    label: "Point 1",
    color: "#06b6d4",
    colorName: "cyan",
    point: { x: 0.75, y: 0.5 },
  },
];

test("builds guide commands in original image pixel coordinates", () => {
  assert.deepEqual(buildAnnotationGuideCommands(annotations, 2000, 1000), [
    {
      kind: "area",
      label: "Area 1",
      color: "#8b5cf6",
      x: 200,
      y: 200,
      w: 600,
      h: 400,
      lineWidth: 8,
    },
    {
      kind: "point",
      label: "Point 1",
      color: "#06b6d4",
      x: 1500,
      y: 500,
      radius: 18,
      lineWidth: 8,
    },
  ]);
});

test("the guide maps a flipped crop back to source pixels without changing the display draft", () => {
  const draft: ImageAnnotation[] = [
    ...annotations,
    {
      id: "sketch-1",
      label: "Sketch 1",
      kind: "stroke",
      color: "#f59e0b",
      colorName: "amber",
      paths: [
        [
          { x: 0, y: 0 },
          { x: 0.5, y: 0.25 },
        ],
        [
          { x: 0.8, y: 0.2 },
          { x: 1, y: 1 },
        ],
      ],
    },
  ];
  const before = structuredClone(draft);
  const mapped = mapDisplayAnnotationsToAsset(draft, {
    topLeft: { x: 0.1, y: 0.2 },
    bottomRight: { x: 0.6, y: 0.7 },
    flipX: true,
    flipY: true,
  });
  const [area, point, sketch] = buildAnnotationGuideCommands(mapped, 2000, 1000);
  assert.ok(area.kind === "area" && point.kind === "point" && sketch.kind === "stroke");
  assert.deepEqual([area.x, area.y, area.w, area.h], [800, 400, 300, 200]);
  assert.deepEqual([point.x, point.y], [450, 450]);
  assert.deepEqual(sketch.paths, [
    [
      { x: 1200, y: 700 },
      { x: 700, y: 575 },
    ],
    [
      { x: 400, y: 600 },
      { x: 200, y: 200 },
    ],
  ]);
  assert.deepEqual(
    mapped.map((item) => item.id),
    draft.map((item) => item.id),
  );
  assert.deepEqual(draft, before);
});

test("renders the untouched image before guide marks and returns a q90 WebP file", async () => {
  const operations: string[] = [];
  const encodings: Array<{ type: string | undefined; quality: number | undefined }> = [];
  const fakeImage = { naturalWidth: 1200, naturalHeight: 800 };
  const fakeContext = {
    moveTo: () => {},
    lineTo: () => {},
    lineCap: "round" as CanvasLineCap,
    lineJoin: "round" as CanvasLineJoin,
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 0,
    font: "",
    textBaseline: "alphabetic" as CanvasTextBaseline,
    drawImage: () => operations.push("draw-image"),
    strokeRect: () => operations.push("stroke-area"),
    fillRect: () => operations.push("fill-area"),
    beginPath: () => operations.push("begin-point"),
    arc: () => operations.push("arc-point"),
    stroke: () => operations.push("stroke-point"),
    fill: () => operations.push("fill-point"),
    measureText: (text: string) => ({ width: text.length * 10 }),
    fillText: (text: string) => operations.push(`label:${text}`),
  };

  const file = await renderAnnotationGuideFile(
    { imageSrc: "https://cdn.berryon.ai/source.png", annotations },
    {
      loadImage: async () => fakeImage,
      createCanvas: (width, height) => {
        assert.equal(width, 1200);
        assert.equal(height, 800);
        return {
          getContext: () => fakeContext,
          toBlob: async (...args: unknown[]) => {
            const [type, quality] = args as [string | undefined, number | undefined];
            encodings.push({ type, quality });
            return new Blob(["webp"], { type: "image/webp" });
          },
        };
      },
    },
  );

  assert.equal(file.name, "seedream-annotation-guide.webp");
  assert.equal(file.type, "image/webp");
  assert.deepEqual(encodings, [{ type: "image/webp", quality: 0.9 }]);
  assert.equal(operations[0], "draw-image");
  assert.ok(operations.includes("stroke-area"));
  assert.ok(operations.includes("arc-point"));
  assert.ok(operations.includes("label:Area 1"));
  assert.ok(operations.includes("label:Point 1"));
});

function createNoopGuideContext() {
  return {
    moveTo: () => {},
    lineTo: () => {},
    lineCap: "round" as CanvasLineCap,
    lineJoin: "round" as CanvasLineJoin,
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 0,
    font: "",
    textBaseline: "alphabetic" as CanvasTextBaseline,
    drawImage: () => {},
    strokeRect: () => {},
    fillRect: () => {},
    beginPath: () => {},
    arc: () => {},
    stroke: () => {},
    fill: () => {},
    measureText: (text: string) => ({ width: text.length * 10 }),
    fillText: () => {},
  };
}

test("falls back to PNG when WebP encoding returns null", async () => {
  const encodings: string[] = [];

  const file = await renderAnnotationGuideFile(
    { imageSrc: "https://cdn.berryon.ai/source.png", annotations: [] },
    {
      loadImage: async () => ({ naturalWidth: 1200, naturalHeight: 800 }),
      createCanvas: () => ({
        getContext: createNoopGuideContext,
        toBlob: async (...args: unknown[]) => {
          const [type] = args as [string | undefined];
          encodings.push(type ?? "missing");
          if (type === "image/webp") return null;
          return new Blob(["png"], { type: "image/png" });
        },
      }),
    },
  );

  assert.equal(file.name, "seedream-annotation-guide.png");
  assert.equal(file.type, "image/png");
  assert.deepEqual(encodings, ["image/webp", "image/png"]);
});

test("falls back to PNG when WebP encoding fails", async () => {
  const encodings: string[] = [];

  const file = await renderAnnotationGuideFile(
    { imageSrc: "https://cdn.berryon.ai/source.png", annotations: [] },
    {
      loadImage: async () => ({ naturalWidth: 1200, naturalHeight: 800 }),
      createCanvas: () => ({
        getContext: createNoopGuideContext,
        toBlob: async (...args: unknown[]) => {
          const [type] = args as [string | undefined];
          encodings.push(type ?? "missing");
          if (type === "image/webp") throw new Error("WebP unavailable");
          return new Blob(["png"], { type: "image/png" });
        },
      }),
    },
  );

  assert.equal(file.name, "seedream-annotation-guide.png");
  assert.equal(file.type, "image/png");
  assert.deepEqual(encodings, ["image/webp", "image/png"]);
});

test("freehand paths retain their positions and separate pen lifts in the source image", () => {
  const result = buildAnnotationGuideCommands(
    [
      {
        id: "sketch-1",
        kind: "stroke",
        label: "Sketch 1",
        color: "#8b5cf6",
        colorName: "violet",
        paths: [
          [
            { x: 0.1, y: 0.2 },
            { x: 0.4, y: 0.5 },
          ],
          [
            { x: 0.3, y: 0.1 },
            { x: 0.3, y: 0.2 },
          ],
        ],
      },
    ],
    2000,
    1000,
  );
  assert.deepEqual(result[0], {
    kind: "stroke",
    label: "Sketch 1",
    color: "#8b5cf6",
    x: 200,
    y: 200,
    lineWidth: 8,
    paths: [
      [
        { x: 200, y: 200 },
        { x: 800, y: 500 },
      ],
      [
        { x: 600, y: 100 },
        { x: 600, y: 200 },
      ],
    ],
  });
});
