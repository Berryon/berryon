import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { Editor, TLImageShape, TLShapeId, TLShapePartial } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { updatePlaceholderWithSvg } = await import("./materialize-svg-placeholder");
const { createDecomposedLayerShape } = await import("@/lib/decompose-client");

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});
after(() => dom.restore());

test("updatePlaceholderWithSvg fetches, sanitizes, replaces placeholder with native svg shape, and preserves pending binding", async () => {
  const rawSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400" onload="alert(1)"><script>bad()</script><rect width="800" height="400" fill="#10b981"/></svg>';
  globalThis.fetch = async () => new Response(rawSvg, { status: 200 });

  const shapes = new Map<string, TLShapePartial>();
  const placeholder: TLImageShape = {
    id: "shape:pending-vec" as TLShapeId,
    type: "image",
    parentId: "page:page" as TLImageShape["parentId"],
    x: 100,
    y: 200,
    rotation: 0,
    props: {
      assetId: "asset:placeholder" as TLImageShape["props"]["assetId"],
      w: 400,
      h: 400,
      crop: null,
    },
    meta: {
      source: "generating",
      name: "fox.png",
      taskId: "task-vec-1",
      modelId: "fal-ai/recraft/vectorize",
      generation: {
        version: 1,
        taskId: "task-vec-1",
        outputIndex: 0,
        status: "pending",
        mediaType: "image",
      },
    },
  } as unknown as TLImageShape;
  shapes.set(placeholder.id, placeholder);

  const editor = {
    getShape: (id: TLShapeId) => shapes.get(id),
    createShape: (partial: TLShapePartial) => {
      shapes.set(partial.id, partial);
    },
    deleteShape: (id: TLShapeId) => {
      shapes.delete(id);
    },
  } as unknown as Editor;

  await updatePlaceholderWithSvg(
    editor,
    placeholder.id,
    "https://img.berryon.ai/projects/p1/images/result.svg",
    "media-1",
    undefined,
    { width: 800, height: 400 },
  );

  assert.equal(shapes.has(placeholder.id), false);
  const created = [...shapes.values()];
  assert.equal(created.length, 1);
  const svgShape = created[0]!;
  assert.equal(svgShape.type, "svg");
  assert.equal((svgShape.props as { w: number; h: number }).w, 400);
  assert.equal((svgShape.props as { w: number; h: number }).h, 200);
  assert.equal((svgShape.props as { name: string }).name, "fox");
  assert.ok(!(svgShape.props as { svgText: string }).svgText.includes("<script"));
  assert.ok(!(svgShape.props as { svgText: string }).svgText.includes("onload"));
  assert.deepEqual((svgShape.meta as { generation: unknown }).generation, {
    version: 1,
    taskId: "task-vec-1",
    outputIndex: 0,
    status: "succeeded",
    mediaType: "image",
    mediaId: "media-1",
  });
});

test("createDecomposedLayerShape creates native svg shape for nb3-editable-svg vector sublayers", () => {
  const shapes = new Map<string, TLShapePartial>();
  const editor = {
    getCurrentPageId: () => "page:page",
    createShape: (partial: TLShapePartial) => {
      shapes.set(partial.id, partial);
    },
    createAssets: () => {},
  } as unknown as Editor;

  const shapeId = createDecomposedLayerShape(
    editor,
    {
      type: "subject",
      r2Url: "https://img.berryon.ai/projects/p1/images/sublayer.svg",
      index: 2,
      bbox: { x: 0.4, y: 0.9, w: 0.2, h: 0.05 },
    },
    { x: 100, y: 200 },
    1024,
    1024,
    undefined,
    {
      layerType: "subject",
      layerIndex: 2,
      decompositionStrategy: "nb3-editable-svg",
      name: "layer-cta-button",
      canvasSize: { width: 1024, height: 1024 },
      layoutBounds: { x: 424, y: 928, width: 176, height: 42 },
      bbox: { x: 424 / 1024, y: 928 / 1024, w: 176 / 1024, h: 42 / 1024 },
      editable: {
        kind: "svg",
        svgText:
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 176 42" width="176" height="42"><rect width="176" height="42" rx="21" fill="#442b2f"/></svg>',
      },
    },
  );

  const created = shapes.get(shapeId);
  assert.ok(created);
  assert.equal(created.type, "svg");
  assert.equal(created.x, 524);
  assert.equal(created.y, 1128);
  assert.equal((created.props as { w: number; h: number }).w, 176);
  assert.equal((created.props as { w: number; h: number }).h, 42);
  assert.equal((created.props as { name: string }).name, "layer-cta-button");
});
