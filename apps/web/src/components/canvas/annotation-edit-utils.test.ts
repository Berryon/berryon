import assert from "node:assert/strict";
import test from "node:test";
import { quoteImageMicroUsd } from "@repo/shared";
import {
  ANNOTATION_EDIT_MODEL_IDS,
  buildAnnotationEditRequest,
  compileAnnotationEditPrompt,
  createImageAnnotation,
  DEFAULT_ANNOTATION_EDIT_MODEL_ID,
  getAnnotationEditMicroUsd,
  getAnnotationUserPrompt,
  getClosestSeedreamAspectRatio,
  getReferencedAnnotationIds,
  hasAnnotationEditInstructions,
  moveImageAnnotation,
  normalizeDragRect,
  normalizeImagePoint,
  resizeNormalizedRect,
} from "./annotation-edit-utils";

const bounds = { x: 100, y: 50, w: 400, h: 200 };

function assertRectNear(
  actual: { x: number; y: number; w: number; h: number },
  expected: { x: number; y: number; w: number; h: number },
) {
  for (const key of ["x", "y", "w", "h"] as const) {
    assert.ok(Math.abs(actual[key] - expected[key]) < Number.EPSILON * 2);
  }
}

test("normalizes point and area geometry against image bounds", () => {
  assert.deepEqual(normalizeImagePoint({ x: 300, y: 150 }, bounds), { x: 0.5, y: 0.5 });
  assert.deepEqual(normalizeImagePoint({ x: 20, y: 400 }, bounds), { x: 0, y: 1 });
  const rect = normalizeDragRect({ x: 420, y: 210 }, { x: 180, y: 70 }, bounds);
  assert.equal(rect.x, 0.2);
  assert.equal(rect.y, 0.1);
  assert.ok(Math.abs(rect.w - 0.6) < Number.EPSILON * 2);
  assert.ok(Math.abs(rect.h - 0.7) < Number.EPSILON * 2);
});

test("allocates stable kind labels and rotates annotation colors", () => {
  const area = createImageAnnotation({
    id: "a1",
    kind: "area",
    geometry: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 },
    existing: [],
  });
  const point = createImageAnnotation({
    id: "p1",
    kind: "point",
    geometry: { x: 0.5, y: 0.5 },
    existing: [area],
  });
  const nextArea = createImageAnnotation({
    id: "a2",
    kind: "area",
    geometry: { x: 0.2, y: 0.2, w: 0.2, h: 0.2 },
    existing: [area, point],
  });

  assert.equal(area.label, "Area 1");
  assert.equal(point.label, "Point 1");
  assert.equal(nextArea.label, "Area 2");
  assert.notEqual(area.color, point.color);
});

test("moves annotations within image bounds and resizes areas from any corner", () => {
  const point = createImageAnnotation({
    id: "p1",
    kind: "point",
    geometry: { x: 0.9, y: 0.1 },
    existing: [],
  });
  const area = createImageAnnotation({
    id: "a1",
    kind: "area",
    geometry: { x: 0.2, y: 0.2, w: 0.4, h: 0.3 },
    existing: [point],
  });

  const movedPoint = moveImageAnnotation(point, { x: 0.3, y: -0.4 });
  assert.equal(movedPoint.kind, "point");
  if (movedPoint.kind !== "point") throw new Error("Expected point annotation");
  assert.deepEqual(movedPoint.point, { x: 1, y: 0 });
  const movedArea = moveImageAnnotation(area, { x: 0.7, y: 0.8 });
  assert.equal(movedArea.kind, "area");
  if (movedArea.kind !== "area" || area.kind !== "area") {
    throw new Error("Expected area annotation");
  }
  assert.deepEqual(movedArea.rect, { x: 0.6, y: 0.7, w: 0.4, h: 0.3 });
  assertRectNear(resizeNormalizedRect(area.rect, "top-left", { x: 0.1, y: 0.1 }), {
    x: 0.3,
    y: 0.3,
    w: 0.3,
    h: 0.2,
  });
  assertRectNear(resizeNormalizedRect(area.rect, "bottom-right", { x: 0.2, y: 0.3 }), {
    x: 0.2,
    y: 0.2,
    w: 0.6,
    h: 0.6,
  });
});

test("compiles structured annotation references into a safe two-image edit prompt", () => {
  const area = createImageAnnotation({
    id: "a1",
    kind: "area",
    geometry: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 },
    existing: [],
  });
  const point = createImageAnnotation({
    id: "p1",
    kind: "point",
    geometry: { x: 0.5, y: 0.5 },
    existing: [area],
  });
  const doc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "annotationReference", attrs: { annotationId: "a1" } },
          { type: "text", text: " 把苹果改成梨，保持手和光影不变。" },
        ],
      },
      {
        type: "paragraph",
        content: [
          { type: "annotationReference", attrs: { annotationId: "p1" } },
          { type: "text", text: " 在这里加一个小发卡。" },
        ],
      },
      {
        type: "paragraph",
        content: [
          { type: "annotationReference", attrs: { annotationId: "missing" } },
          { type: "text", text: "" },
        ],
      },
    ],
  };

  const prompt = compileAnnotationEditPrompt(doc, [area, point]);

  assert.match(prompt, /Reference image 1 is the untouched source image/);
  assert.match(prompt, /Reference image 2 is the same image with visual edit annotations/);
  assert.match(prompt, /Area 1, marked by the violet rectangle/);
  assert.match(prompt, /Point 1, marked by the cyan point/);
  assert.match(prompt, /把苹果改成梨/);
  assert.match(prompt, /在这里加一个小发卡/);
  assert.match(prompt, /Do not reproduce any annotation marks/);
  assert.doesNotMatch(prompt, /missing/);
  assert.deepEqual(getReferencedAnnotationIds(doc), ["a1", "p1", "missing"]);
  assert.equal(hasAnnotationEditInstructions(doc, [area, point]), true);
  assert.equal(
    hasAnnotationEditInstructions(
      {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "annotationReference", attrs: { annotationId: "a1" } }],
          },
        ],
      },
      [area],
    ),
    false,
  );
});

test("chooses the closest Seedream aspect ratio for the source image", () => {
  assert.equal(getClosestSeedreamAspectRatio(1200, 900), "4:3");
  assert.equal(getClosestSeedreamAspectRatio(900, 1600), "9:16");
  assert.equal(getClosestSeedreamAspectRatio(1500, 1000), "3:2");
});

test("builds valid requests for the supported annotation edit models", () => {
  const area = createImageAnnotation({
    id: "a1",
    kind: "area",
    geometry: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 },
    existing: [],
  });
  const doc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "annotationReference", attrs: { annotationId: "a1" } },
          { type: "text", text: " replace the cup with a vase" },
        ],
      },
    ],
  };

  assert.equal(DEFAULT_ANNOTATION_EDIT_MODEL_ID, "nano-banana-3");
  assert.deepEqual(ANNOTATION_EDIT_MODEL_IDS, [
    "nano-banana-3",
    "seedream-5-pro",
    "gpt-image-2",
    "gpt-image-2.5-flare",
    "gpt-image-2.5-sunburst",
    "nano-banana-2",
  ]);

  const requests = ANNOTATION_EDIT_MODEL_IDS.map((modelId) =>
    buildAnnotationEditRequest({
      projectId: "d733cf47-4e6b-4187-b4f5-a79fd6828604",
      modelId,
      originalImageUrl: "https://cdn.berryon.ai/original.png",
      guideImageUrl: "https://cdn.berryon.ai/guide.png",
      sourceWidth: 1600,
      sourceHeight: 900,
      doc,
      annotations: [area],
    }),
  );

  for (const request of requests) {
    assert.equal(request.numberOfImages, 1);
    assert.deepEqual(request.referenceImages, [
      "https://cdn.berryon.ai/original.png",
      "https://cdn.berryon.ai/guide.png",
    ]);
    assert.match(request.prompt, /replace the cup with a vase/);
  }

  assert.deepEqual(
    requests.map(({ model, aspectRatio, imageSize, quality, width, height }) => ({
      model,
      aspectRatio,
      imageSize,
      quality,
      width,
      height,
    })),
    [
      {
        model: "nano-banana-3",
        aspectRatio: "16:9",
        imageSize: "2K",
        quality: undefined,
        width: undefined,
        height: undefined,
      },
      {
        model: "seedream-5-pro",
        aspectRatio: "16:9",
        imageSize: "2K",
        quality: undefined,
        width: undefined,
        height: undefined,
      },
      {
        model: "gpt-image-2",
        aspectRatio: "auto",
        imageSize: "1K",
        quality: "medium",
        width: undefined,
        height: undefined,
      },
      ...["gpt-image-2.5-flare", "gpt-image-2.5-sunburst"].map((model) => ({
        model,
        aspectRatio: "auto",
        imageSize: "1K",
        quality: "medium",
        width: undefined,
        height: undefined,
      })),
      {
        model: "nano-banana-2",
        aspectRatio: "16:9",
        imageSize: "2K",
        quality: undefined,
        width: undefined,
        height: undefined,
      },
    ],
  );

  assert.equal(
    getAnnotationEditMicroUsd("nano-banana-3", 1600, 900),
    quoteImageMicroUsd({
      modelId: "nano-banana-3",
      imageSize: "2K",
      numberOfImages: 1,
      referenceImageCount: 2,
      aspectRatio: "16:9",
    }).microUsd,
  );
});

test("freehand guides describe the intended shape without painting guide marks into the result", () => {
  const stroke = createImageAnnotation({
    id: "stroke-1",
    kind: "stroke",
    existing: [],
    geometry: [
      [
        { x: 0.8, y: 0.1 },
        { x: 1, y: 0.3 },
      ],
    ],
  });
  const moved = moveImageAnnotation(stroke, { x: 0.5, y: -0.5 });
  assert.equal(moved.kind, "stroke");
  if (moved.kind === "stroke")
    assert.deepEqual(moved.paths, [
      [
        { x: 0.8, y: 0 },
        { x: 1, y: 0.19999999999999998 },
      ],
    ]);
  const doc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "annotationReference", attrs: { annotationId: stroke.id } },
          { type: "text", text: "Place a red apple here" },
        ],
      },
    ],
  };
  assert.equal(hasAnnotationEditInstructions(doc, [stroke]), true);
  assert.equal(getAnnotationUserPrompt(doc, [stroke]), "[Sketch 1]Place a red apple here");
  const prompt = compileAnnotationEditPrompt(doc, [stroke]);
  assert.match(prompt, /violet freehand sketch/);
  assert.match(prompt, /intended shapes and proportions/);
  assert.match(prompt, /Do not reproduce.*freehand strokes/);
});
