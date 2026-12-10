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
const { useAIStore } = await import("@/stores/use-ai-store");
const { onCanvasSaveRequest } = await import("@/lib/canvas-events");
const { sanitizeSerializableMeta } = await import("@/lib/generation-binding");
const { buildLayerRecomposePrompt, DecomposedGroupToolbar, isDecomposedGroupShape } = await import(
  "./decomposed-group-toolbar"
);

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
const originalFetch = globalThis.fetch;

afterEach(() => {
  cleanup();
  for (const editor of editors.splice(0)) editor.dispose();
  document.body.replaceChildren();
  useAIStore.setState({ projectId: null });
  globalThis.fetch = originalFetch;
});
after(() => dom.restore());

function createTestEditor(): Editor {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(null), {
      status: 200,
      headers: { "content-type": "application/json" },
    })) as typeof fetch;

  const container = document.createElement("div");
  document.body.appendChild(container);
  const editor = new TldrawEditor({
    store: createTLStore({ shapeUtils: defaultShapeUtils, bindingUtils: defaultBindingUtils }),
    shapeUtils: defaultShapeUtils,
    bindingUtils: defaultBindingUtils,
    tools: defaultTools,
    getContainer: () => container,
  });
  editors.push(editor);
  return editor;
}

function renderToolbar(editor: Editor, groupId: ReturnType<typeof createShapeId>) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(
        EditorContext.Provider,
        { value: editor },
        React.createElement(DecomposedGroupToolbar, { groupId }),
      ),
    ),
  );
}

test("DecomposedGroupToolbar renders actions for decomposed groups and ungroups children on click", () => {
  const editor = createTestEditor();
  useAIStore.setState({ projectId: "proj-1" });

  const childA = createShapeId("layer-bg");
  const childB = createShapeId("layer-fg");
  const groupId = createShapeId("decomposed-group");

  editor.createShapes([
    {
      id: groupId,
      type: "group",
      x: 0,
      y: 0,
      meta: sanitizeSerializableMeta({ decompositionSourceId: "shape:orig" }),
    },
    {
      id: childA,
      type: "geo",
      parentId: groupId,
      x: 0,
      y: 0,
      props: { w: 200, h: 200 },
      meta: sanitizeSerializableMeta({ layerType: "background", layerIndex: 0 }),
    },
    {
      id: childB,
      type: "geo",
      parentId: groupId,
      x: 20,
      y: 20,
      props: { w: 100, h: 100 },
      meta: sanitizeSerializableMeta({ layerType: "subject", layerIndex: 1 }),
    },
  ]);
  editor.select(groupId);

  const { getByTestId, getByText } = renderToolbar(editor, groupId);

  const toolbar = getByTestId("decomposed-group-toolbar");
  assert.ok(toolbar);
  assert.ok(toolbar.className.includes("overflow-x-auto"));
  assert.ok(getByText("studio.decomposedGroup.recompose"));
  assert.ok(getByText("studio.decomposedGroup.merge"));
  assert.ok(getByText("studio.decomposedGroup.exportPng"));

  const ungroupedCalls: string[][] = [];
  let saveRequests = 0;
  const offSave = onCanvasSaveRequest(() => {
    saveRequests += 1;
  });
  editor.ungroupShapes = ((ids: Parameters<Editor["ungroupShapes"]>[0]) => {
    ungroupedCalls.push(ids.map((item) => (typeof item === "string" ? item : item.id)));
    return editor;
  }) as Editor["ungroupShapes"];

  const ungroupButton = getByText("studio.decomposedGroup.ungroup").closest("button");
  assert.ok(ungroupButton);
  fireEvent.click(ungroupButton);
  offSave();

  assert.deepEqual(ungroupedCalls, [[groupId]]);
  assert.equal(saveRequests, 1);
  assert.ok(editor.getShape(childA));
  assert.ok(editor.getShape(childB));
});

test("DecomposedGroupToolbar renders nothing for regular non-decomposed groups", () => {
  const editor = createTestEditor();
  const childA = createShapeId("regular-a");
  const childB = createShapeId("regular-b");
  const groupId = createShapeId("regular-group");

  editor.createShapes([
    { id: groupId, type: "group", x: 0, y: 0 },
    { id: childA, type: "geo", parentId: groupId, x: 0, y: 0, props: { w: 50, h: 50 } },
    { id: childB, type: "geo", parentId: groupId, x: 60, y: 0, props: { w: 50, h: 50 } },
  ]);

  const group = editor.getShape(groupId);
  assert.ok(group);
  assert.equal(isDecomposedGroupShape(editor, group), false);

  const { queryByTestId } = renderToolbar(editor, groupId);
  assert.equal(queryByTestId("decomposed-group-toolbar"), null);
  assert.match(
    buildLayerRecomposePrompt(true),
    /Preserve the exact object layout, positions, scales, rotations/,
  );
});
