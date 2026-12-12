import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider, initReactI18next } = await import("react-i18next");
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
const { SvgShapeUtil } = await import("@/lib/shapes/svg/svg-shape-util");
const { SvgToolbar } = await import("./svg-toolbar");

const i18n = createInstance();
await i18n.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  ns: ["canvas", "common"],
  defaultNS: "canvas",
  resources: { en: { canvas: {}, common: {} } },
  react: { useSuspense: false },
});

const editors: Editor[] = [];

afterEach(() => {
  cleanup();
  for (const editor of editors.splice(0)) editor.dispose();
  document.body.replaceChildren();
});
after(() => dom.restore());

test("SvgToolbar extracts palette swatches and updates shape.meta.colorOverrides on preset click", () => {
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

  const id = createShapeId("svg-toolbar-test");
  editor.createShape({
    id,
    type: "svg",
    x: 200,
    y: 250,
    props: {
      w: 240,
      h: 240,
      svgText:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect fill="#D95D39" width="100" height="100"/><circle fill="#1C2541" cx="50" cy="50" r="20"/></svg>',
      name: "fox",
    },
    meta: sanitizeSerializableMeta({ naturalWidth: 1024, naturalHeight: 1024 }),
  });
  editor.select(id);

  const { getAllByTestId, getByTestId } = render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(
        EditorContext.Provider,
        { value: editor },
        React.createElement(SvgToolbar),
      ),
    ),
  );

  const swatches = getAllByTestId("svg-color-swatch");
  assert.equal(swatches.length, 2);

  fireEvent.click(swatches[0]);
  const preset = getByTestId("svg-preset-2563EB");
  fireEvent.click(preset);

  const updated = editor.getShape(id);
  const overrides = (updated?.meta as { colorOverrides?: Record<string, string> })?.colorOverrides;
  assert.equal(overrides?.["#D95D39"], "#2563EB");

  fireEvent.click(getByTestId("svg-preset-transparent"));
  const knockedOut = editor.getShape(id);
  const koOverrides = (knockedOut?.meta as { colorOverrides?: Record<string, string> })
    ?.colorOverrides;
  assert.equal(koOverrides?.["#D95D39"], "none");
});

test("SvgToolbar collapses >6 palette colors into +N overflow trigger and popover", () => {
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

  const colors = [
    "#111827",
    "#2563EB",
    "#16A34A",
    "#F97316",
    "#EF4444",
    "#8B5CF6",
    "#EAB308",
    "#EC4899",
  ];
  const id = createShapeId("svg-toolbar-overflow-test");
  editor.createShape({
    id,
    type: "svg",
    x: 200,
    y: 250,
    props: {
      w: 240,
      h: 240,
      svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${colors
        .map((c) => `<rect fill="${c}" width="10" height="10" />`)
        .join("")}</svg>`,
      name: "multi",
    },
    meta: sanitizeSerializableMeta({ naturalWidth: 1024, naturalHeight: 1024 }),
  });
  editor.select(id);

  const { getAllByTestId, getByTestId } = render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(
        EditorContext.Provider,
        { value: editor },
        React.createElement(SvgToolbar),
      ),
    ),
  );

  assert.equal(getAllByTestId("svg-color-swatch").length, 6);
  const overflowBtn = getByTestId("svg-palette-overflow-trigger");
  assert.equal(overflowBtn.textContent, "+2");

  fireEvent.click(overflowBtn);
  const popover = getByTestId("svg-overflow-popover");
  assert.ok(popover);
  const overflowSwatches = getAllByTestId("svg-overflow-swatch");
  assert.equal(overflowSwatches.length, 2);

  fireEvent.click(overflowSwatches[1]);
  fireEvent.click(getByTestId("svg-preset-2563EB"));
  const updated = editor.getShape(id);
  const overrides = (updated?.meta as { colorOverrides?: Record<string, string> })?.colorOverrides;
  assert.equal(overrides?.["#EC4899"], "#2563EB");
});
