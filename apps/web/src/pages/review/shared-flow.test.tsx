import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { nodeFlow } from "@/locales/en/node-flow";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { SharedFlowCanvas } = await import("./shared-flow");
after(() => {
  cleanup();
  dom.restore();
});
test("browse opens text and prompt details without editor controls", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { nodeFlow } } });
  const nodes = ["One", "Two"].map((title, index) => ({
    id: title,
    title,
    type: "text" as const,
    text: `Draft ${title}`,
    prompt: `Prompt ${title}`,
    media: null,
    position: { x: index * 300, y: 0 },
    references: [],
  }));
  const view = render(
    <I18nextProvider i18n={i18n}>
      <SharedFlowCanvas
        projectId="test"
        flow={{ nodes, edges: [], allowCopy: false, name: "Preview" }}
      />
    </I18nextProvider>,
  );
  fireEvent.click(view.getByRole("button", { name: "Browse nodes" }));
  assert.match(view.getByRole("dialog").textContent ?? "", /Draft One/);
  fireEvent.click(view.getByRole("button", { name: "Next" }));
  assert.match(view.getByRole("dialog").textContent ?? "", /Prompt Two/);
  assert.equal(
    document.querySelector("input,textarea,[contenteditable=true],.react-flow__node.draggable"),
    null,
  );
});
