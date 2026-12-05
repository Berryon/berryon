import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { getImageModelConfig } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { getNodeFlowImageModelDefaults } from "@/lib/node-flow-image-models";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowImageModelSelector } = await import("./image-model-selector");
const { NodeFlowUIProvider } = await import("./context");
const { NODE_FLOW_IMAGE_CATALOG } = await import("@/lib/node-flow-image-models");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const selections: { nodeId: string; model: string }[] = [];
const ui = {
  document: undefined,
  disabled: false,
  busy: false,
  pollingError: null,
  planTier: "free",
  imageDisplayZoom: 1,
  getImageModelDraft: (model: string, count: number) => {
    const defaults = getNodeFlowImageModelDefaults(model as never);
    return defaults ? { image: defaults, count } : null;
  },
  onSelectImageModel: (nodeId: string, model: string) => selections.push({ nodeId, model }),
};

function renderSelector(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      NodeFlowUIProvider,
      { value: ui as never },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowImageModelSelector, {
          nodeId: "node-1",
          model: "seedream-5-lite",
          count: 1,
          disabled: false,
          ...overrides,
        } as never),
      ),
    ),
  );
}

beforeEach(() => {
  selections.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("selector trigger shows the current model name", () => {
  renderSelector();
  const label = getImageModelConfig("seedream-5-lite").name;
  const trigger = screen.getByRole("button", { name: label });
  // The visible label comes from the localized catalog copy; assert it names the same model.
  assert.match((trigger.textContent ?? "").toLowerCase(), /seedream 5/);
});

test("selector lists the full catalog with unavailable no-model rows", () => {
  renderSelector();
  const label = getImageModelConfig("seedream-5-lite").name;
  fireEvent.click(screen.getByRole("button", { name: label }));
  assert.ok(screen.getByRole("dialog", { name: label }));
  const rows = window.document.querySelectorAll(".nf-image-model-option");
  assert.equal(rows.length, NODE_FLOW_IMAGE_CATALOG.length);
  // Entries without a Berryon model are unavailable with the localized reason.
  const unavailable = [...rows].filter((row) => row.getAttribute("aria-disabled") === "true");
  assert.ok(unavailable.length > 0);
  // Current registry has every image model on the free tier, so these rows come from catalog
  // entries without a Berryon model; the plan-gating branch is not exercisable here.
});

test("selecting a connected catalog model reports its internal model", () => {
  renderSelector();
  const label = getImageModelConfig("seedream-5-lite").name;
  fireEvent.click(screen.getByRole("button", { name: label }));
  const pro = window.document.querySelector('[data-model-id="doubao-seedream-5.0-pro"]') as Element;
  assert.equal(pro.getAttribute("aria-disabled"), "false");
  fireEvent.click(pro);
  assert.deepEqual(selections, [{ nodeId: "node-1", model: "seedream-5-pro" }]);
  assert.equal(window.document.querySelector('[data-model-id="doubao-seedream-5.0-pro"]'), null);
});

test("unavailable catalog entries do not report a selection", () => {
  renderSelector();
  const label = getImageModelConfig("seedream-5-lite").name;
  fireEvent.click(screen.getByRole("button", { name: label }));
  const unavailable = window.document.querySelector(
    '[data-model-id="nano-banana-flash-lite"]',
  ) as Element;
  assert.equal(unavailable.getAttribute("aria-disabled"), "true");
  fireEvent.click(unavailable);
  assert.deepEqual(selections, []);
  assert.ok(screen.getByRole("dialog"));
});

test("disabled selector disables the trigger", () => {
  renderSelector({ disabled: true });
  const label = getImageModelConfig("seedream-5-lite").name;
  assert.equal((screen.getByRole("button", { name: label }) as HTMLButtonElement).disabled, true);
});
