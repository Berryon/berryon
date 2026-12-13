import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const {
  createShapeId,
  createTLStore,
  defaultAddFontsFromNode,
  defaultBindingUtils,
  defaultShapeUtils,
  defaultTools,
  Editor: TldrawEditor,
  tipTapDefaultExtensions,
  toRichText,
} = await import("tldraw");
const { sanitizeSerializableMeta } = await import("@/lib/generation-binding");
const { SvgShapeUtil } = await import("@/lib/shapes/svg/svg-shape-util");
const { BerryonTextShapeUtil } = await import("@/lib/shapes/text/berryon-text-util");
const { serializeShapesToEditableSvg } = await import("./canvas-svg-export");

const editors: Editor[] = [];

afterEach(() => {
  for (const editor of editors.splice(0)) editor.dispose();
  document.body.replaceChildren();
});
after(() => dom.restore());

function createTestEditor(): Editor {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const shapeUtils = [
    ...defaultShapeUtils.filter((u) => u.type !== "text"),
    BerryonTextShapeUtil,
    SvgShapeUtil,
  ];
  const editor = new TldrawEditor({
    store: createTLStore({ shapeUtils, bindingUtils: defaultBindingUtils }),
    shapeUtils,
    bindingUtils: defaultBindingUtils,
    tools: defaultTools,
    textOptions: {
      addFontsFromNode: defaultAddFontsFromNode,
      tipTapConfig: { extensions: tipTapDefaultExtensions },
    },
    getContainer: () => container,
  });
  editors.push(editor);
  return editor;
}

test("serializeShapesToEditableSvg exports standard <text> without foreignObject for layered groups", () => {
  const editor = createTestEditor();
  const groupId = createShapeId("grp");
  const svgId = createShapeId("svg-item");
  const textId = createShapeId("txt-item");

  editor.createShapes([
    { id: groupId, type: "group", x: 0, y: 0, meta: sanitizeSerializableMeta({}) },
    {
      id: svgId,
      type: "svg",
      parentId: groupId,
      x: 10,
      y: 20,
      props: {
        w: 200,
        h: 100,
        svgText:
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="#2B2118"/></svg>',
        name: "cta-pill",
      },
      meta: sanitizeSerializableMeta({ colorOverrides: { "#2B2118": "#2563EB" } }),
    },
    {
      id: textId,
      type: "text",
      parentId: groupId,
      x: 40,
      y: 45,
      props: { richText: toRichText("¥36 立即品鉴"), w: 140, autoSize: false, textAlign: "middle" },
      meta: sanitizeSerializableMeta({ textLayout: { color: "#FFFFFF", fontSize: 24 } }),
    },
  ]);

  const groupShape = editor.getShape(groupId);
  assert.ok(groupShape);
  const exported = serializeShapesToEditableSvg(editor, [groupShape]);
  assert.ok(exported);
  assert.ok(exported.includes("<text "));
  assert.ok(exported.includes("¥36 立即品鉴"));
  assert.ok(exported.includes("#2563EB"));
  assert.ok(!exported.includes("<foreignObject"));
});

test("serializeShapesToEditableSvg avoids duplicate root attributes and namespaces colliding gradient IDs", () => {
  const editor = createTestEditor();
  const firstId = createShapeId("svg-a");
  const secondId = createShapeId("svg-b");

  editor.createShapes([
    {
      id: firstId,
      type: "svg",
      x: 0,
      y: 0,
      props: {
        w: 120,
        h: 80,
        svgText:
          '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><defs><linearGradient id="g0"><stop offset="0" stop-color="#ff0000"/><stop offset="1" stop-color="#990000"/></linearGradient></defs><path fill="url(#g0)" d="M0 0h64v64H0z"/></svg>',
        name: "grad-red",
      },
      meta: sanitizeSerializableMeta({}),
    },
    {
      id: secondId,
      type: "svg",
      x: 150,
      y: 0,
      props: {
        w: 120,
        h: 80,
        svgText:
          '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><defs><linearGradient id="g0"><stop offset="0" stop-color="#0000ff"/><stop offset="1" stop-color="#000099"/></linearGradient></defs><path fill="url(#g0)" d="M0 0h64v64H0z"/></svg>',
        name: "grad-blue",
      },
      meta: sanitizeSerializableMeta({}),
    },
  ]);

  const exported = serializeShapesToEditableSvg(editor, [
    editor.getShape(firstId)!,
    editor.getShape(secondId)!,
  ]);
  assert.ok(exported);
  const parsed = new DOMParser().parseFromString(exported, "image/svg+xml");
  assert.equal(parsed.querySelector("parsererror"), null);
  const gradients = [...parsed.querySelectorAll("linearGradient")];
  assert.equal(gradients.length, 2);
  const ids = gradients.map((g) => g.getAttribute("id"));
  assert.equal(new Set(ids).size, 2);
  const fills = [...parsed.querySelectorAll("path")].map((p) => p.getAttribute("fill"));
  assert.deepEqual(
    fills,
    ids.map((id) => `url(#${id})`),
  );
  assert.ok(gradients[0].querySelector('stop[stop-color="#ff0000"]'));
  assert.ok(gradients[1].querySelector('stop[stop-color="#0000ff"]'));
});
