import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { SvgShape } from "./svg-shape-util";

const dom = installDomTestGlobals();
const React = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const {
  createShapeId,
  createTLStore,
  defaultBindingUtils,
  defaultShapeUtils,
  defaultTools,
  Editor: TldrawEditor,
  EditorContext,
} = await import("tldraw");
const { sanitizeSerializableMeta } = await import("@/lib/generation-binding");
const { SvgShapeUtil } = await import("./svg-shape-util");

const editors: Editor[] = [];

afterEach(() => {
  for (const editor of editors.splice(0)) editor.dispose();
  document.body.replaceChildren();
});
after(() => dom.restore());

test("SvgShapeUtil renders recolored data URI in component and <image> in toSvg", () => {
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
  editors.push(editor);

  const id = createShapeId("svg-1");
  editor.createShape({
    id,
    type: "svg",
    x: 0,
    y: 0,
    props: {
      w: 300,
      h: 300,
      svgText:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect fill="#D95D39" width="100" height="100"/></svg>',
      name: "fox-logo",
    },
    meta: sanitizeSerializableMeta({
      naturalWidth: 1024,
      naturalHeight: 1024,
      colorOverrides: { "#D95D39": "#2563EB" },
    }),
  });

  const shape = editor.getShape(id) as SvgShape | undefined;
  assert.ok(shape && shape.type === "svg");
  const util = new SvgShapeUtil(editor);
  const svgOut = util.toSvg(shape);
  const html = renderToStaticMarkup(
    React.createElement(EditorContext.Provider, { value: editor }, svgOut),
  );
  assert.ok(html.includes("%232563EB"));
  assert.ok(!html.includes("%23D95D39"));
});
