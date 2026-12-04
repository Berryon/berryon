import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { describe, it } from "node:test";
import { runInNewContext } from "node:vm";
import {
  BRAND_FONTS,
  editableTextLayerSchema,
  editableVectorLayerSchema,
  layerMetadataSchema,
  roundedRectPath,
} from "@repo/shared";
import { transformSync } from "esbuild";
import {
  Box,
  createTLSchema,
  defaultShapeSchemas,
  Editor,
  GroupShapeUtil,
  ImageShapeUtil,
  Mat,
  TextShapeUtil,
  toRichText,
} from "tldraw";
import { pickTopSubjectLayer, sortLayersForCreation } from "./decompose-layer-utils";
import { defaultTextLayout, supportedWeight } from "./shapes/text/text-layout";
import {
  canvasVectorStyleSchema,
  getVectorStyle,
  type VectorBoxShape,
  VectorBoxShapeUtil,
  vectorBoxOutline,
  vectorBoxStyle,
} from "./shapes/vector-box";

function loadModule(path: string, dependencies: Record<string, unknown>) {
  const module = { exports: {} as Record<string, (...args: any[]) => any> };
  const code = transformSync(readFileSync(new URL(path, import.meta.url), "utf8"), {
    loader: "tsx",
    format: "cjs",
    target: "es2022",
  }).code;
  runInNewContext(code, {
    module,
    require: (name: string) => dependencies[name] ?? {},
    React: {
      createElement: (type: unknown, props: object | null, ...children: unknown[]) => ({
        type,
        props: { ...props, children },
      }),
    },
  });
  return module.exports;
}

test("semantic layers preserve pixel bounds, editable text, vectors, hidden state and raster logos", () => {
  let next = 0;
  const created: any[] = [];
  const assets: any[] = [];
  const { createDecomposedLayerShape } = loadModule("./decompose-client.ts", {
    "@repo/shared": { BRAND_FONTS },
    tldraw: {
      createShapeId: () => `shape:${++next}`,
      AssetRecordType: { createId: () => `asset:${next}` },
      toRichText,
    },
    "@/lib/shapes/text/text-layout": { defaultTextLayout, supportedWeight },
    "@/lib/generation-binding": {
      sanitizeSerializableMeta: (meta: unknown) => JSON.parse(JSON.stringify(meta)),
    },
  });
  const editor = {
    getCurrentPageId: () => "page:p",
    createShape: (shape: unknown) => created.push(shape),
    createAssets: (items: unknown[]) => assets.push(...items),
  };
  const layer = {
    type: "subject",
    index: 1,
    r2Url: "https://example.com/layer.png",
    bbox: { x: 0, y: 0, w: 1, h: 1 },
  };
  const metadata = {
    canvasSize: { width: 1000, height: 1000 },
    layoutBounds: { x: -20, y: 30, width: 200, height: 100 },
    hidden: true,
  };
  const text = editableTextLayerSchema.parse({
    kind: "text",
    text: "Editable",
    fontFamily: "Unknown Font",
    fontSize: 24,
    fontWeight: 700,
    color: "#00000080",
    lineHeight: 1.2,
  });
  createDecomposedLayerShape(editor, layer, { x: 10, y: 20 }, 500, 500, "source", {
    ...metadata,
    editable: text,
  });
  assert.equal(created[0].type, "text");
  assert.equal(created[0].x, 0);
  assert.equal(created[0].y, 35);
  assert.equal(created[0].opacity, 0);
  assert.equal(created[0].meta.layerVisibleOpacity, 128 / 255);
  assert.equal(created[0].props.scale, 0.5);
  assert.deepEqual(created[0].props.richText, toRichText("Editable"));
  assert.equal(created[0].meta.fontApproximation, true);
  assert.equal(created[0].meta.originalLayerUrl, layer.r2Url);
  const vector = editableVectorLayerSchema.parse({
    kind: "vector",
    color: "#ff0000",
    borderRadius: 20,
    borderRadiusCorners: [15, 8, 0, 4],
    borderWidth: 2,
    borderColor: "#ECD099",
  });
  createDecomposedLayerShape(editor, layer, { x: 0, y: 0 }, 500, 500, "source", {
    ...metadata,
    editable: vector,
  });
  assert.equal(created[1].type, "vector-box");
  assert.equal(created[1].meta.editable.borderRadius, 10);
  assert.deepEqual(created[1].meta.editable.borderRadiusCorners, [7.5, 4, 0, 2]);
  assert.equal(created[1].meta.editable.borderWidth, 1);
  assert.equal(created[1].meta.editable.borderColor, "#ECD099");
  createDecomposedLayerShape(editor, layer, { x: 0, y: 0 }, 500, 500, "source", {
    ...metadata,
    name: "Logo",
  });
  assert.equal(created[2].type, "image");
  assert.equal(assets.length, 1);
  createDecomposedLayerShape(
    editor,
    layer,
    { x: 0, y: 0 },
    500,
    500,
    "source",
    {
      ...metadata,
      imageFit: { fit: "contain", positionX: "right", positionY: "bottom" },
    },
    { width: 100, height: 100 },
  );
  assert.equal(created[3].props.w, 50);
  assert.equal(created[3].props.h, 50);
  assert.equal(created[3].x, 40);
  assert.equal(created[3].y, 15);
  createDecomposedLayerShape(
    editor,
    layer,
    { x: 0, y: 0 },
    500,
    500,
    "source",
    {
      ...metadata,
      imageFit: { fit: "cover", positionX: "right", positionY: "bottom" },
    },
    { width: 100, height: 100 },
  );
  assert.equal(created[4].props.w, 100);
  assert.equal(created[4].props.crop.topLeft.y, 0.5);
  assert.equal(created[4].props.crop.bottomRight.y, 1);
  createDecomposedLayerShape(editor, layer, { x: 0, y: 0 }, 500, 500, "source", {
    ...metadata,
    editable: text,
    textMode: "svg",
  });
  assert.equal(created[5].type, "image");
  assert.equal(created[5].meta.textMode, "svg");
  assert.equal(created[5].meta.editable.text, "Editable");
  assert.equal(created[5].meta.fontApproximation, undefined);
  createDecomposedLayerShape(editor, layer, { x: 0, y: 0 }, 500, 500, "source", {
    ...metadata,
    editable: text,
    textMode: "font",
  });
  assert.equal(created[6].type, "text");
  assert.equal(created[6].meta.textMode, "font");
  assert.equal(created[6].meta.fontApproximation, true);
  createDecomposedLayerShape(
    editor,
    layer,
    { x: 0, y: 0 },
    500,
    500,
    "source",
    {
      ...metadata,
      imageFit: { fit: "contain", positionX: "right", positionY: "bottom" },
      imageStyle: editableVectorLayerSchema.parse({
        kind: "vector",
        color: "#112233",
        borderRadius: 24,
        borderRadiusCorners: [0, 18, 2, 4],
      }),
    },
    { width: 100, height: 100 },
  );
  assert.equal(created[7].props.w, 100);
  assert.equal(created[7].props.h, 50);
  assert.equal(created[7].x, -10);
  assert.equal(created[7].meta.imageStyle.color, "#112233");
  assert.equal(created[7].meta.imageStyle.borderRadius, 12);
  assert.deepEqual(created[7].meta.imageStyle.borderRadiusCorners, [0, 9, 1, 2]);
  for (const [alignment, expected] of [
    ["left", "start"],
    ["center", "middle"],
    ["right", "end"],
  ]) {
    createDecomposedLayerShape(editor, layer, { x: 0, y: 0 }, 500, 500, "source", {
      ...metadata,
      editable: { ...text, textAlign: alignment },
      textMode: "font",
    });
    assert.equal(created.at(-1).props.textAlign, expected);
  }
  const cap = editableVectorLayerSchema.parse({
    kind: "vector",
    color: "#fedcba",
    borderRadiusCorners: [4096, 2048, 0, 0],
  });
  for (const field of ["editable", "imageStyle"]) {
    createDecomposedLayerShape(editor, layer, { x: 0, y: 0 }, 2000, 2000, "source", {
      ...metadata,
      [field]: cap,
    });
    const enlarged = created.at(-1);
    const display = canvasVectorStyleSchema.parse(enlarged.meta[field]);
    assert.deepEqual(display.borderRadiusCorners, [8192, 4096, 0, 0]);
    assert.equal(vectorBoxStyle(display).backgroundColor, "#fedcba");
    assert.equal(
      vectorBoxOutline(enlarged.props, display).props.d,
      roundedRectPath(400, 200, [200, 100, 0, 0]),
    );
  }
  const schema = createTLSchema({
    shapes: { ...defaultShapeSchemas, "vector-box": { props: VectorBoxShapeUtil.props } },
  });
  const defaults = {
    text: TextShapeUtil.prototype.getDefaultProps(),
    image: ImageShapeUtil.prototype.getDefaultProps(),
    "vector-box": VectorBoxShapeUtil.prototype.getDefaultProps(),
  };
  for (const shape of created) {
    assert.doesNotThrow(
      () =>
        schema.types.shape.validate({
          typeName: "shape",
          index: "a1",
          rotation: 0,
          isLocked: false,
          ...shape,
          props: { ...defaults[shape.type as keyof typeof defaults], ...shape.props },
        }),
      `${shape.type} props must be accepted by the real tldraw schema`,
    );
  }
});

test("whole-task imports merge edits and use a persisted group to avoid duplicate retry/reload imports", () => {
  let failAt = -1;
  const shapes = new Map<string, any>();
  const created: any[] = [];
  const { importDecomposedTask } = loadModule("./import-decomposed-task.ts", {
    tldraw: { createShapeId: (id: string) => `shape:${id}` },
    "@/i18n": { i18n: { t: (key: string) => key } },
    "./generation-binding": { sanitizeSerializableMeta: (meta: unknown) => meta },
    "./layerize-draft": {
      readLayerizeDraft: () => ({
        layers: [
          {
            index: 1,
            hidden: true,
            textMode: "font",
            layoutBounds: { x: -10, y: 20, width: 100, height: 100 },
          },
        ],
      }),
    },
    "./decompose-client": {
      createDecomposedLayerShape: (...args: any[]) => {
        if (created.length + 1 === failAt) throw new Error("Invalid provider layer");
        created.push(args[6]);
        const id = `shape:${created.length}`;
        shapes.set(id, { id, type: "image", parentId: "page:p", meta: {} });
        return id;
      },
    },
  });
  const editor = {
    getShape: (id: string) => shapes.get(id),
    getCurrentPageShapes: () => [...shapes.values()],
    getViewportPageBounds: () => ({ center: { x: 0, y: 0 } }),
    markHistoryStoppingPoint() {},
    run: (callback: () => void) => callback(),
    createShape: (shape: any) => shapes.set(shape.id, shape),
    getCurrentPageState: () => ({ focusedGroupId: null }),
    getSortedChildIdsForParent: (id: string) =>
      [...shapes.values()].filter((shape) => shape.parentId === id).map((shape) => shape.id),
    reparentShapes(ids: string[], parentId: string) {
      for (const id of ids) shapes.get(id).parentId = parentId;
      const parent = shapes.get(parentId);
      if (parent?.type === "group") nativeGroup.onChildrenChange(parent);
    },
    deleteShapes(ids: string[]) {
      for (const id of ids) shapes.delete(id);
    },
    updateShape(shape: any) {
      shapes.set(shape.id, { ...shapes.get(shape.id), ...shape });
    },
    select() {},
    zoomToSelection() {},
  };
  const nativeGroup = new GroupShapeUtil(editor as any);
  const results = [1, 0].map((index) => ({
    url: "https://example.com/layer.png",
    mediaType: "image",
    width: 500,
    height: 500,
    layerMetadata: {
      layerType: "subject",
      layerIndex: index,
      zOrder: index,
      bbox: { x: 0, y: 0, w: 1, h: 1 },
    },
  }));
  importDecomposedTask(editor, "task", results);
  importDecomposedTask(editor, "task", results);
  assert.equal(created.length, 2);
  assert.equal(created[0].layerIndex, 0);
  assert.equal(created[1].hidden, true);
  assert.equal(created[1].textMode, "font");
  assert.equal(created[1].layoutBounds.x, -10);
  assert.equal(shapes.get("shape:marketing-task").meta.marketingTaskId, "task");
  assert.equal(editor.getSortedChildIdsForParent("shape:marketing-task").length, 2);
  importDecomposedTask(editor, "single", [results[0]]);
  importDecomposedTask(editor, "single", [results[0]]);
  assert.equal(created.length, 3);
  assert.equal(shapes.has("shape:marketing-single"), false);
  assert.equal(shapes.get("shape:3").meta.marketingTaskId, "single");
  const beforeFailure = [...shapes.keys()];
  failAt = created.length + 2;
  assert.throws(() => importDecomposedTask(editor, "retry", results), /Invalid provider layer/);
  assert.deepEqual([...shapes.keys()], beforeFailure);
  failAt = -1;
  importDecomposedTask(editor, "retry", results);
  assert.equal(editor.getSortedChildIdsForParent("shape:marketing-retry").length, 2);
});

test("provider z-order wins over legacy background-first sorting", () => {
  const common = { r2Url: "https://example.com/layer.png", bbox: { x: 0, y: 0, w: 1, h: 1 } };
  const layers = [
    { ...common, type: "background" as const, index: 0, zOrder: 5 },
    { ...common, type: "subject" as const, index: 1, zOrder: 1 },
  ];
  assert.deepEqual(
    sortLayersForCreation(layers).map((layer) => layer.index),
    [1, 0],
  );
});

const fullBbox = { x: 0, y: 0, w: 1, h: 1 };
const layers = [
  { type: "subject" as const, r2Url: "s1", index: 2, bbox: fullBbox },
  { type: "background" as const, r2Url: "bg", index: 0, bbox: fullBbox },
  { type: "subject" as const, r2Url: "s0", index: 1, bbox: fullBbox },
];

describe("sortLayersForCreation", () => {
  it("orders background first, then subjects by index ascending", () => {
    const out = sortLayersForCreation(layers);
    assert.deepEqual(
      out.map((l) => l.r2Url),
      ["bg", "s0", "s1"],
    );
  });
});

describe("pickTopSubjectLayer", () => {
  it("returns the subject with the highest index", () => {
    const top = pickTopSubjectLayer(layers);
    assert.equal(top?.r2Url, "s1");
  });

  it("returns null when there is only a background", () => {
    const only = [layers[1]];
    assert.equal(pickTopSubjectLayer(only), null);
  });
});

test("border-only vectors stay visible without expanding their layout bounds", () => {
  const style = vectorBoxStyle(
    editableVectorLayerSchema.parse({ kind: "vector", borderWidth: 2, borderColor: "#ECD099" }),
  );
  assert.equal(style.backgroundColor, "#00000000");
  assert.equal(style.border, "2px solid #ECD099");
  assert.equal(style.boxSizing, "border-box");
});

test("vector canvas, indicator and SVG follow the explicit corners over the scalar fallback", () => {
  const util = VectorBoxShapeUtil.prototype;
  const corners = [15, 8, 0, 4] as [number, number, number, number];
  const props = { w: 100, h: 50 };
  const editable = { kind: "vector", borderRadius: 2 };
  const shape: Pick<VectorBoxShape, "props" | "meta"> = {
    props,
    meta: { editable: { ...editable, borderRadiusCorners: corners } },
  };
  const vector = shape as VectorBoxShape;
  assert.equal(util.component(vector).props.children.props.style.borderRadius, "15px 8px 0px 4px");
  assert.equal(util.indicator(vector).props.d, roundedRectPath(100, 50, corners));
  assert.equal(
    util.toSvg(vector).props.children.props.children.props.style.borderRadius,
    "15px 8px 0px 4px",
  );
  const legacy = { ...vector, meta: { editable } };
  assert.equal(util.indicator(legacy).props.rx, 2);
  assert.equal(util.component(legacy).props.children.props.style.borderRadius, 2);
});

test("the radius field preserves scaled corners, saves valid changes and leaves invalid drafts unapplied", () => {
  const shape = {
    id: "shape:cap",
    type: "vector-box",
    meta: {
      editable: canvasVectorStyleSchema.parse({
        kind: "vector",
        borderRadiusCorners: [8192, 4096, 0, 0],
      }),
    },
  };
  let saves = 0;
  let invalid = false;
  const editor = {
    getOnlySelectedShape: () => shape,
    isShapeOrAncestorLocked: () => false,
    updateShape: (next: typeof shape) => Object.assign(shape, next),
  };
  const { VectorLayerPanel } = loadModule("../components/canvas/vector-layer-panel.tsx", {
    react: { useId: () => "cap", useState: () => [invalid, (value: boolean) => (invalid = value)] },
    "react-i18next": { useTranslation: () => ({ t: (key: string) => key }) },
    tldraw: { useEditor: () => editor, useValue: (_: string, read: () => unknown) => read() },
    "@/lib/shapes/vector-box": { canvasVectorStyleSchema, getVectorStyle },
    "@/lib/generation-binding": {
      sanitizeSerializableMeta: (data: object) => JSON.parse(JSON.stringify(data)),
    },
    "@/lib/canvas-events": { requestCanvasSave: () => saves++ },
    "@/lib/ime-keyboard": { isComposingKey: (event: KeyboardEvent) => event.isComposing },
  });
  const field = (name: string) =>
    VectorLayerPanel().props.children.find((label: any) => label?.props?.htmlFor === `cap-${name}`)
      .props.children[1].props;
  const submit = (value: string) => field("radius").onBlur({ currentTarget: { value } });
  assert.equal(field("radius").defaultValue, "8192 4096 0 0");
  field("color").onChange({ target: { value: "#123456" } });
  assert.deepEqual(shape.meta.editable.borderRadiusCorners, [8192, 4096, 0, 0]);
  submit("15 15 0 0");
  assert.equal(field("radius").defaultValue, "15 15 0 0");
  assert.equal(shape.meta.editable.color, "#123456");
  for (const draft of ["15 15", "-1", "1e500", ""]) {
    submit(draft);
    assert.equal(field("radius")["aria-invalid"], true);
    assert.deepEqual(shape.meta.editable.borderRadiusCorners, [15, 15, 0, 0]);
  }
  const currentTarget = { value: "99", blur: () => submit(currentTarget.value) };
  const event = { currentTarget, preventDefault() {}, nativeEvent: { isComposing: true } };
  field("radius").onKeyDown({ ...event, key: "Enter" });
  field("radius").onKeyDown({ ...event, key: "Escape", nativeEvent: {} });
  assert.equal(currentTarget.value, "15 15 0 0");
  assert.equal(saves, 2);
  currentTarget.value = "0";
  field("radius").onKeyDown({ ...event, key: "Enter", nativeEvent: {} });
  assert.equal(shape.meta.editable.borderRadius, 0);
  assert.equal("borderRadiusCorners" in shape.meta.editable, false);
  assert.equal(saves, 3);
});

test("styled contain images retain the complete background frame in rendering and export", async () => {
  const { styledImageContent, BerryonImageShapeUtil } = loadModule("./image-shape-util.tsx", {
    react: { memo: (fn: unknown) => fn },
    "@repo/shared": { layerMetadataSchema, roundedRectPath },
    tldraw: {
      ImageShapeUtil: class {
        editor = { getAsset: () => ({ type: "image", props: { w: 100, h: 100 } }) };
        component(shape: unknown) {
          return { type: "native-image", shape };
        }
        async toSvg(shape: unknown) {
          return { type: "native-image", shape };
        }
      },
    },
    "./shapes/vector-box": { canvasVectorStyleSchema, vectorBoxOutline, vectorBoxStyle },
  });
  const shape = {
    props: { w: 100, h: 50, crop: null },
    meta: { imageFit: { fit: "contain", positionX: "right", positionY: "bottom" } },
  };
  const content = styledImageContent(shape, { w: 100, h: 100 });
  assert.equal(content.shape.props.w, 50);
  assert.equal(content.shape.props.h, 50);
  assert.equal(content.x, 50);
  assert.equal(content.y, 0);
  assert.equal(shape.props.w, 100);
  const styledShape = {
    ...shape,
    id: "shape:test",
    props: { ...shape.props, assetId: "asset:test" },
    meta: {
      ...shape.meta,
      imageStyle: editableVectorLayerSchema.parse({
        kind: "vector",
        color: "#112233",
        borderRadius: 12,
      }),
    },
  };
  const util = new (BerryonImageShapeUtil as any)();
  const exported = await util.toSvg(styledShape, {});
  const [defs, background, clipped] = exported.props.children;
  assert.equal(defs.props.children[0].props.children[0].props.rx, 12);
  assert.equal(background.props.children[0].props.style.backgroundColor, "#112233");
  assert.equal(clipped.props.children[0].props.transform, "translate(50 0)");
  assert.equal(clipped.props.children[0].props.children[0].shape.props.w, 50);

  const corners = [15, 8, 0, 4] as const;
  const mixed = {
    ...styledShape,
    meta: {
      ...styledShape.meta,
      imageStyle: {
        ...styledShape.meta.imageStyle,
        borderRadiusCorners: [...corners],
        borderWidth: 4,
        borderColor: "#ff0000",
      },
    },
  };
  const frame = util.component(mixed);
  assert.equal(frame.props.style.overflow, "hidden");
  assert.equal(frame.props.style.borderRadius, "15px 8px 0px 4px");
  assert.equal(frame.props.children[0].props.children[0].type, "native-image");
  const paintedBorder = frame.props.children[1].props.children[0];
  assert.equal(paintedBorder.props.d, roundedRectPath(100, 50, [...corners], 2));
  assert.equal(paintedBorder.props.stroke, "#ff0000");
  assert.equal(paintedBorder.props.strokeWidth, 4);
  const [mixedDefs, backdrop, image, exportedBorder] = (await util.toSvg(mixed, {})).props.children;
  assert.equal(exportedBorder.props.d, paintedBorder.props.d);
  assert.equal(exportedBorder.props.stroke, "#ff0000");
  assert.equal(exportedBorder.props.strokeWidth, 4);
  const clip = mixedDefs.props.children[0];
  assert.equal(clip.props.children[0].props.d, roundedRectPath(100, 50, [...corners]));
  assert.equal(backdrop.props.children[0].props.style.borderRadius, "15px 8px 0px 4px");
  assert.equal(image.props.clipPath, `url(#${clip.props.id})`);
  assert.equal(image.props.children[0].props.children[0].type, "native-image");
});

test("the shared artwork exporter renders a group containing vector, text and image layers", async () => {
  const group = { id: "shape:group", type: "group", opacity: 1, meta: {}, props: {} };
  const children = ["vector-box", "text", "image"].map((type) => ({
    id: `shape:${type}`,
    type,
    parentId: group.id,
    opacity: 1,
    meta: {},
    props: { assetId: type === "image" ? "asset:image" : undefined },
  }));
  const shapes = [group, ...children];
  const rendered: string[][] = [];
  const downloads: Array<[Blob, string]> = [];
  const conversions: string[] = [];
  const originals: string[] = [];
  const { renderArtwork, exportCanvasImage } = loadModule("./canvas-artwork-export.ts", {
    "./download-utils": {
      downloadBlob: (blob: Blob, name: string) => downloads.push([blob, name]),
      encodeImageBlob: (blob: Blob, format: string) => {
        conversions.push(format);
        return blob;
      },
      getImageExportFileName: (name: string, format: string) =>
        name.replace(/\.png$/, `.${format}`),
      exportImageAsFormatWithFallback: (url: string) => {
        originals.push(url);
        return { success: true };
      },
    },
    tldraw: { Box },
    "@/i18n": { i18n: { t: (key: string) => key } },
    "./canvas-layer-actions": { selectionRoots: (_editor: unknown, ids: string[]) => ids },
    "./shapes/text/text-layout": { getTextLayout: () => null },
    "./cdn-image": { loadCdnImage: () => ({ decode: async () => undefined }) },
  });
  const blob = new Blob(["result"], { type: "image/png" });
  const editor = {
    getCurrentPageId: () => "page:p",
    getCurrentPageShapesSorted: () => shapes,
    getShape: (id: string) => shapes.find((shape) => shape.id === id),
    hasAncestor: (shape: (typeof children)[number], id: string) => shape.parentId === id,
    getShapeAncestors: () => [],
    getAsset: () => ({ props: { src: "https://example.com/layer.png" } }),
    getShapePageBounds: () => new Box(0, 0, 100, 80),
    user: { getIsDarkMode: () => false },
    toImage: async (ids: string[]) => {
      rendered.push(ids);
      return { blob };
    },
  };
  const result = await renderArtwork(editor, [group.id]);
  assert.equal(result.blob, blob);
  assert.deepEqual(
    Array.from(rendered[0]),
    children.map((shape) => shape.id),
  );
  const image = children[2];
  const url = "https://example.com/layer.png";
  assert.equal(await exportCanvasImage(editor, image.id, url, "frame.png", "png"), true);
  image.meta = { imageStyle: { kind: "vector", borderRadiusCorners: [15, 15, 0, 0] } };
  for (const format of ["png", "jpg", "webp"]) {
    assert.equal(await exportCanvasImage(editor, image.id, url, "frame.png", format), true);
    assert.deepEqual(Array.from(rendered.at(-1)!), [image.id]);
  }
  assert.deepEqual(downloads, [
    [blob, "frame.png"],
    [blob, "frame.jpg"],
    [blob, "frame.webp"],
  ]);
  assert.deepEqual(conversions, ["jpg", "webp"]);
  image.opacity = 0;
  assert.equal(await exportCanvasImage(editor, image.id, url, "frame.png", "png"), false);
  assert.deepEqual(originals, [url]);
});

test("native reparenting retains the original frame origin when a layer overhangs negatively", () => {
  const group = {
    id: "shape:group",
    type: "group",
    x: 200,
    y: 100,
    rotation: 0,
    parentId: "page:p",
    index: "a1",
    meta: { exportBounds: { x: 0, y: 0, w: 500, h: 500 } },
  };
  const children = [
    {
      id: "shape:left",
      type: "image",
      x: 190,
      y: 90,
      rotation: 0,
      parentId: "page:p",
      index: "a2",
    },
    {
      id: "shape:background",
      type: "image",
      x: 200,
      y: 100,
      rotation: 0,
      parentId: "page:p",
      index: "a3",
    },
  ];
  const shapes = new Map<string, any>([group, ...children].map((shape) => [shape.id, shape]));
  const editor = {
    getShape: (id: string) => shapes.get(id),
    getShapePageTransform: (value: string | { id: string }) => {
      const shape = shapes.get(typeof value === "string" ? value : value.id);
      return Mat.Translate(shape.x, shape.y);
    },
    getSortedChildIdsForParent: (id: string) =>
      [...shapes.values()].filter((shape) => shape.parentId === id).map((shape) => shape.id),
    run: (callback: () => void) => callback(),
    updateShapes: (updates: any[]) => {
      for (const update of updates) shapes.set(update.id, { ...shapes.get(update.id), ...update });
    },
  };
  Editor.prototype.reparentShapes.call(
    editor as any,
    children.map((shape) => shape.id) as any,
    group.id as any,
  );
  new GroupShapeUtil(editor as any).onChildrenChange(group as any);
  assert.equal(shapes.get(group.id).x, 200);
  assert.equal(shapes.get(group.id).y, 100);
  assert.equal(shapes.get("shape:left").x, -10);
  assert.equal(shapes.get("shape:left").y, -10);
  const exportedOrigin = editor.getShapePageTransform(group).applyToPoint(group.meta.exportBounds);
  assert.equal(exportedOrigin.x, 200);
  assert.equal(exportedOrigin.y, 100);
});
