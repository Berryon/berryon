import assert from "node:assert/strict";
import test, { after } from "node:test";
import type { Editor, TLShapeId } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const {
  AssetRecordType,
  createShapeId: makeShapeId,
  createTLStore,
  defaultBindingUtils,
  defaultShapeUtils,
  defaultTools,
  Editor: TldrawEditor,
} = await import("tldraw");
const { SvgShapeUtil } = await import("@/lib/shapes/svg/svg-shape-util");
after(() => dom.restore());
const { inspectVectorizedSvg, placeVectorizedSvgOnCanvas } = await import("./inkvec-presets");

test("counts only geometry tags and measures UTF-8 bytes", () => {
  const svg =
    '<svg><text>树</text><path/><rect/><circle/><ellipse/><polygon/><polyline/><line x1="0"/><linearGradient/></svg>';
  assert.deepEqual(inspectVectorizedSvg(svg), { pathCount: 7, byteSize: Buffer.byteLength(svg) });
  assert.equal(inspectVectorizedSvg("<svg/>").pathCount, 0);
});

test("places a sanitized native SVG beside the original and saves the selection", () => {
  const events: string[] = [];
  const order: string[] = [];
  let created: {
    id: string;
    type: string;
    x: number;
    y: number;
    props: { w: number; h: number; svgText: string; name: string };
    meta: Record<string, unknown>;
  };
  let source = true;
  let createCalls = 0;
  let shouldCreate = true;
  let createdShape: typeof created | undefined;
  const editor = {
    getShape: (lookupId: string) => {
      if (lookupId === createdShape?.id) return createdShape;
      return source ? { type: "image", props: { w: 320, h: 160 } } : null;
    },
    getShapePageBounds: () => ({ x: 10, y: 20, w: 320, h: 160 }),
    getZoomLevel: () => 1,
    getViewportPageBounds: () => ({ x: 0, y: 0, w: 1200, h: 800 }),
    getCurrentPageShapes: () => [],
    createShape: (shape: typeof created) => {
      order.push("create");
      createCalls++;
      created = shape;
      createdShape = shouldCreate ? shape : undefined;
    },
    markHistoryStoppingPoint: (name?: string) => {
      order.push(`mark:${name ?? ""}`);
    },
    select: (id: string) => events.push(id),
  } as unknown as Editor;
  window.addEventListener("canvas:requestSave", () => events.push("save"), { once: true });
  const params = {
    editor,
    sourceShapeId: "shape:src" as TLShapeId,
    svgText: '<svg viewBox="0 0 1024 512"><path onclick="evil()"/></svg>',
    baseName: "tree",
  };
  const id = placeVectorizedSvgOnCanvas(params);
  assert.deepEqual(order, ["mark:place-vectorized-svg", "create"]);
  assert.deepEqual(events, [id, "save"]);
  assert.equal(created!.id, id);
  assert.equal(created!.type, "svg");
  assert.equal(created!.x, 350);
  assert.equal(created!.y, 20);
  assert.equal(created!.props.name, "tree");
  assert.doesNotMatch(created!.props.svgText, /onclick/);
  assert.deepEqual([created!.props.w, created!.props.h], [320, 160]);
  assert.deepEqual(created!.meta, { source: "uploaded", naturalWidth: 1024, naturalHeight: 512 });
  source = false;
  placeVectorizedSvgOnCanvas(params);
  assert.deepEqual([created!.props.w, created!.props.h], [420, 210]);
  shouldCreate = false;
  const beforeEvents = events.length;
  assert.throws(() => placeVectorizedSvgOnCanvas(params), /CREATE_SVG_FAILED/);
  assert.equal(createCalls, 3);
  assert.equal(events.length, beforeEvents);
  assert.throws(() => placeVectorizedSvgOnCanvas({ ...params, svgText: "invalid" }));
});

test("undoing placed SVG keeps prior image move intact and redo restores the SVG", () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const shapeUtils = [...defaultShapeUtils, SvgShapeUtil];
  const editor = new TldrawEditor({
    store: createTLStore({ shapeUtils, bindingUtils: defaultBindingUtils }),
    shapeUtils,
    bindingUtils: defaultBindingUtils,
    tools: defaultTools,
    getContainer: () => container,
  });
  try {
    const srcId = makeShapeId("src");
    const assetId = AssetRecordType.createId("src");
    editor.createAssets([
      {
        id: assetId,
        type: "image",
        typeName: "asset",
        props: {
          w: 120,
          h: 80,
          src: "data:image/png;base64,YQ==",
          name: "logo.png",
          mimeType: "image/png",
          isAnimated: false,
        },
        meta: {},
      },
    ]);
    editor.createShape({ id: srcId, type: "image", x: 0, y: 0, props: { assetId, w: 120, h: 80 } });
    editor.markHistoryStoppingPoint("move");
    editor.updateShape({ id: srcId, type: "image", x: 150, y: 0 });

    const svgId = placeVectorizedSvgOnCanvas({
      editor,
      sourceShapeId: srcId,
      svgText:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M0 0h64v64H0z"/></svg>',
      baseName: "logo",
    });
    assert.ok(editor.getShape(svgId));

    editor.undo();
    assert.equal(editor.getShape(svgId), undefined);
    assert.equal(editor.getShape(srcId)?.x, 150);

    editor.redo();
    assert.ok(editor.getShape(svgId));
    assert.equal(editor.getShape(srcId)?.x, 150);
  } finally {
    editor.dispose();
    container.remove();
  }
});
