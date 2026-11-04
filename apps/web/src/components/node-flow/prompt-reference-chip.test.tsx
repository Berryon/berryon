import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowPromptReferenceChip } = await import("./prompt-reference-chip");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: string[] = [];

function renderChip(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowPromptReferenceChip, {
        title: "Reference image",
        src: "https://media.berryon.art/reference.png",
        selected: false,
        disabled: false,
        onDelete: () => calls.push("delete"),
        onMoveEarlier: () => calls.push("earlier"),
        onMoveLater: () => calls.push("later"),
        ...overrides,
      } as never),
    ),
  );
}

function chip() {
  return screen.getByRole("group", { name: "Reference image" });
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("an unselected chip shows the label without actions", () => {
  renderChip();
  assert.ok(chip());
  assert.ok(screen.getByText("Reference image"));
  assert.equal(
    screen.queryByRole("button", { name: nodeFlowEn.promptEditor.removeReference }),
    null,
  );
  assert.equal(screen.queryByRole("img"), null);
});

test("selected chips expose move and remove actions", () => {
  renderChip({ selected: true, nodeId: "node-1", assetId: "asset-1" });
  assert.equal(chip().getAttribute("data-selected"), "true");
  assert.equal(chip().getAttribute("data-reference-node-id"), "node-1");
  assert.equal(chip().getAttribute("data-reference-asset-id"), "asset-1");
  fireEvent.click(
    screen.getByRole("button", { name: nodeFlowEn.promptEditor.moveReferenceEarlier }),
  );
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.promptEditor.moveReferenceLater }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.promptEditor.removeReference }));
  assert.deepEqual(calls, ["earlier", "later", "delete"]);
});

test("disabled chips hide and disable their actions", () => {
  renderChip({ selected: true, disabled: true });
  assert.equal(
    screen.queryByRole("button", { name: nodeFlowEn.promptEditor.removeReference }),
    null,
  );
  assert.equal(chip().getAttribute("data-selected"), "true");
});

test("fallback chips render a placeholder icon and never open a preview", async () => {
  renderChip({ src: undefined, fallbackImage: true });
  assert.ok(chip().querySelector("svg"));
  await act(async () => {
    fireEvent.mouseEnter(chip());
    await new Promise((resolve) => setTimeout(resolve, 400));
  });
  assert.equal(screen.queryByRole("img", { name: "Reference image" }), null);
});

test("move callbacks are optional", () => {
  renderChip({ selected: true, onMoveEarlier: undefined, onMoveLater: undefined });
  assert.equal(
    screen.queryByRole("button", { name: nodeFlowEn.promptEditor.moveReferenceEarlier }),
    null,
  );
  assert.equal(
    screen.queryByRole("button", { name: nodeFlowEn.promptEditor.moveReferenceLater }),
    null,
  );
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.promptEditor.removeReference }));
  assert.deepEqual(calls, ["delete"]);
});
