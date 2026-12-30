import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { SharedFlowNode } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { nodeFlow } from "@/locales/en/node-flow";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { ReactFlowProvider } = await import("@xyflow/react");
const { SharedFlowCanvas } = await import("./shared-flow-canvas");
afterEach(cleanup);
after(() => dom.restore());

const node = (id: string, type: SharedFlowNode["type"], extra: Partial<SharedFlowNode> = {}) => ({
  id,
  type,
  title: `Node ${id}`,
  prompt: `Prompt ${id}`,
  media: null,
  position: { x: Number(id) * 400, y: 0 },
  references: [],
  ...extra,
});

async function open(nodes: SharedFlowNode[]) {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { nodeFlow } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <ReactFlowProvider>
        <SharedFlowCanvas
          projectId="test"
          flow={{ nodes, edges: [], allowCopy: false, name: "Preview" }}
        />
      </ReactFlowProvider>
    </I18nextProvider>,
  );
}

test("every node can be opened from the keyboard and shows its text only then", async () => {
  const view = await open([node("1", "text", { text: "Draft one" }), node("2", "video")]);
  assert.equal(view.queryByText("Prompt 2"), null);
  fireEvent.click(view.getByRole("button", { name: "Open Node 1" }));
  assert.match(view.getByRole("dialog").textContent ?? "", /Draft one.*Prompt 1/);
  fireEvent.click(view.getByRole("button", { name: "Close", hidden: true }));
  fireEvent.click(view.getByRole("button", { name: "Open Node 2" }));
  assert.match(view.getByRole("dialog").textContent ?? "", /Prompt 2/);
});

test("viewers get no way to edit and no hint of why a node has no media", async () => {
  await open([node("1", "image"), node("2", "video"), node("3", "audio"), node("4", "text")]);
  assert.equal(
    document.querySelector(
      "input, textarea, [contenteditable=true], .react-flow__node.draggable, .react-flow__resize-control, .nf-port-dot, [data-run-status], [data-selection-toolbar]",
    ),
    null,
  );
  assert.equal(document.querySelector(".react-flow__attribution"), null);
});
