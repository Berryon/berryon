import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import type { ReactNode } from "react";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { NodeFlowImageEditActions, NodeFlowImageEditEditor } from "./image-edit-context";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowImageEditProvider, useNodeFlowImageEdit } = await import("./image-edit-context");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

function Actions() {
  const actions = useNodeFlowImageEdit();
  return React.createElement(
    "span",
    { "data-testid": "actions" },
    actions
      ? `crop:${typeof actions.cropImage},resize:${typeof actions.resizeImage},split:${typeof actions.splitImageToGrid}`
      : "none",
  );
}

function renderWithProvider(
  document = createNodeFlowDocument(),
  editor: NodeFlowImageEditEditor = { addNode: () => null, addImageNodes: () => null },
  children: ReactNode = React.createElement(Actions),
) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowImageEditProvider, { document, editor } as never, children),
    ),
  );
}

beforeEach(() => cleanup());
afterEach(() => cleanup());
after(() => dom.restore());

test("the hook returns null outside the provider", () => {
  render(React.createElement(Actions));
  assert.equal(screen.getByTestId("actions").textContent, "none");
});

test("the provider exposes crop, resize and grid-split actions", () => {
  renderWithProvider();
  assert.equal(
    screen.getByTestId("actions").textContent,
    "crop:function,resize:function,split:function",
  );
});

test("the provider renders with the batch image insert editor contract", () => {
  const inserted: { position: { x: number; y: number }; media: { id: string }; title: string }[] =
    [];
  const editor = {
    addNode: () => null,
    addImageNodes: (
      entries: { position: { x: number; y: number }; media: { id: string }; title: string }[],
    ) => {
      inserted.push(...entries);
      return entries.map((_entry, index) => ({ id: `inserted-${index}` }));
    },
  };
  renderWithProvider(createNodeFlowDocument(), editor);
  assert.equal(
    screen.getByTestId("actions").textContent,
    "crop:function,resize:function,split:function",
  );
  // The editor method is captured but only runs through the browser-side split pipeline, which
  // needs a real canvas + assets API; DOM coverage for the pipeline stays in the browser slice.
  assert.deepEqual(inserted, []);
});

test("an image too small for the chosen grid stops before inserting nodes", async () => {
  const inserted: unknown[] = [];
  const editor: NodeFlowImageEditEditor = {
    addNode: () => null,
    addImageNodes: (entries) => {
      inserted.push(...entries);
      return entries.map((_entry, index) => ({ id: `inserted-${index}` }));
    },
  };
  const capture: { split?: NodeFlowImageEditActions["splitImageToGrid"] } = {};
  function CaptureActions() {
    const actions = useNodeFlowImageEdit();
    if (actions) capture.split = actions.splitImageToGrid;
    return null;
  }
  renderWithProvider(createNodeFlowDocument(), editor, React.createElement(CaptureActions));
  assert.equal(typeof capture.split, "function");
  const source = {
    nodeId: "node-1",
    url: "https://example.com/source.png",
    width: 3,
    height: 3,
    title: "Tiny",
  };
  // The grid planner rejects before any image load/upload, so this exercises the provider's
  // localized failure mapping without a network request or canvas work.
  await assert.doesNotReject(async () => capture.split?.(source, 2));
  assert.deepEqual(inserted, []);
});
