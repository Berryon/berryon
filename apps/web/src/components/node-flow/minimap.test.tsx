import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, render, screen, waitFor } = await import("@testing-library/react");
const { ReactFlow } = await import("@xyflow/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowUIProvider } = await import("./context");
const { NodeFlowMiniMap } = await import("./minimap");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

function renderMinimap() {
  return render(
    React.createElement(
      NodeFlowUIProvider,
      { value: { disabled: false } as never },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          ReactFlow,
          {
            nodes: [{ id: "a", position: { x: 0, y: 0 }, data: {} }],
            edges: [],
            fitView: false,
          },
          React.createElement(NodeFlowMiniMap),
        ),
      ),
    ),
  );
}

beforeEach(() => {
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("renders the minimap shell, native map, viewport frame and pointer layer", async () => {
  const { container } = renderMinimap();
  await waitFor(() => assert.ok(container.querySelector(".nf-minimap-shell")));
  assert.ok(container.querySelector(".nf-minimap-viewport"));
  assert.ok(container.querySelector(".nf-minimap-pointer"));
  const native = container.querySelector(".nf-minimap-native");
  assert.ok(native);
  assert.ok(screen.getByRole("img", { name: nodeFlowEn.workbench.minimap }));
});

test("the shell carries the canvas wheel-guard classes", async () => {
  const { container } = renderMinimap();
  await waitFor(() => assert.ok(container.querySelector(".nf-minimap-shell")));
  const shell = container.querySelector(".nf-minimap-shell") as HTMLElement;
  for (const name of ["nodrag", "nopan", "nowheel"]) assert.ok(shell.classList.contains(name));
});

test("unmounting the minimap does not throw and removes the shell", async () => {
  const { container, unmount } = renderMinimap();
  await waitFor(() => assert.ok(container.querySelector(".nf-minimap-shell")));
  assert.doesNotThrow(() => unmount());
  assert.equal(globalThis.document.body.querySelector(".nf-minimap-shell"), null);
});
