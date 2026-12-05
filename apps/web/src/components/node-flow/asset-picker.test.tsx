import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowAssetPicker } = await import("./asset-picker");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: string[] = [];

function renderPicker(overrides: Record<string, unknown> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowAssetPicker, {
          open: true,
          onOpenChange: (open: boolean) => calls.push(`open:${open}`),
          disabled: false,
          onSelect: () => calls.push("select"),
          ...overrides,
        } as never),
      ),
    ),
  );
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("a closed asset picker renders no dialog", () => {
  renderPicker({ open: false });
  assert.equal(screen.queryByRole("dialog"), null);
});

test("the picker shows its header with a disabled upload action without a session", () => {
  renderPicker();
  assert.ok(screen.getByRole("dialog"));
  assert.ok(screen.getByText(nodeFlowEn.assets.title));
  assert.ok(screen.getByText(nodeFlowEn.assets.description));
  const upload = screen.getByRole("button", {
    name: nodeFlowEn.assets.upload,
  }) as HTMLButtonElement;
  assert.equal(upload.disabled, true);
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.close }) as HTMLButtonElement).disabled,
    false,
  );
});

test("closing the picker reports the closed state", () => {
  renderPicker();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.close }));
  assert.deepEqual(calls, ["open:false"]);
});

test("an empty library shows the empty state", async () => {
  renderPicker();
  const empty = await screen.findByText(nodeFlowEn.assets.empty);
  assert.ok(empty);
});
