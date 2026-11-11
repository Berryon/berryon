import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { NodeFlowImageDraft } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowSeedreamParameters } = await import("./image-parameters");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const changes: Partial<NodeFlowImageDraft>[] = [];
const settings = { model: "seedream-5-lite", aspectRatio: "1:1", imageSize: "2K" } as const;

function renderParameters(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowSeedreamParameters, {
        settings,
        disabled: false,
        onChange: (patch: Partial<NodeFlowImageDraft>) => changes.push(patch),
        ...overrides,
      } as never),
    ),
  );
}

beforeEach(() => {
  changes.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("seedream parameters render nothing for models this panel does not support", () => {
  const { container } = renderParameters({
    settings: { model: "seedream-4.5", aspectRatio: "16:9", imageSize: "2K" },
  });
  assert.equal(container.innerHTML, "");
});

test("seedream parameters render nothing for an unsupported ratio", () => {
  const { container } = renderParameters({
    // 21:9 is a supported preset, so use a value outside the ratio table for this branch.
    settings: { model: "seedream-5-lite", aspectRatio: "5:4", imageSize: "2K" },
  });
  assert.equal(container.innerHTML, "");
});

test("seedream parameters render nothing for an unsupported quality", () => {
  const { container } = renderParameters({
    settings: { model: "seedream-5-lite", aspectRatio: "1:1", imageSize: "1K" },
  });
  assert.equal(container.innerHTML, "");
});

test("the trigger summarizes the current ratio and quality", () => {
  renderParameters();
  const trigger = screen.getByRole("button", { name: "Image settings" });
  assert.match(trigger.textContent ?? "", /1:1/);
  assert.match(trigger.textContent ?? "", /2K/);
});

test("disabled parameters disable the trigger", () => {
  renderParameters({ disabled: true });
  assert.equal(
    (screen.getByRole("button", { name: "Image settings" }) as HTMLButtonElement).disabled,
    true,
  );
});

test("the popover applies ratio and quality changes", () => {
  renderParameters();
  fireEvent.click(screen.getByRole("button", { name: "Image settings" }));
  assert.ok(screen.getByRole("dialog", { name: "Image settings" }));
  assert.equal(screen.getByRole("button", { name: "1:1" }).getAttribute("aria-pressed"), "true");
  assert.equal(screen.getByRole("button", { name: "2K" }).getAttribute("aria-pressed"), "true");
  fireEvent.click(screen.getByRole("button", { name: "16:9" }));
  fireEvent.click(screen.getByRole("button", { name: "3K" }));
  assert.deepEqual(changes, [{ aspectRatio: "16:9" }, { imageSize: "3K" }]);
});

test("seedream-5-pro lists and applies its own quality options", () => {
  renderParameters({
    settings: { model: "seedream-5-pro", aspectRatio: "1:1", imageSize: "2K" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Image settings" }));
  assert.ok(screen.getByRole("button", { name: "1K" }));
  assert.ok(screen.getByRole("button", { name: "2K" }));
  fireEvent.click(screen.getByRole("button", { name: "1K" }));
  assert.deepEqual(changes, [{ imageSize: "1K" }]);
});

test("seedream-5.5 lists 1K and 2K and applies a size change", () => {
  renderParameters({
    settings: { model: "seedream-5.5", aspectRatio: "3:2", imageSize: "2K" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Image settings" }));
  assert.ok(screen.getByRole("button", { name: "2K" }));
  assert.equal(screen.queryByRole("button", { name: "3K" }), null);
  fireEvent.click(screen.getByRole("button", { name: "1K" }));
  assert.deepEqual(changes, [{ imageSize: "1K" }]);
});
