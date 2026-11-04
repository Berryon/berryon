import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";
import { getNodeFlowSaveTargets } from "@/lib/node-flow-save-targets";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowSaveAssetsDialog } = await import("./save-assets-dialog");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const document = createNodeFlowDocument();
const node = createNodeFlowNode(
  "image",
  { x: 0, y: 0 },
  { id: "node-1", title: "Image", prompt: "p" },
);
node.media = { id: "media-1", url: "https://media.berryon.art/one.png" };
document.nodes.push(node);
const items = getNodeFlowSaveTargets(document, ["node-1"]);

const calls: string[] = [];

function renderDialog(overrides: Record<string, unknown> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowSaveAssetsDialog, {
          open: true,
          items,
          onOpenChange: (open: boolean) => calls.push(`open:${open}`),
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

test("a closed save dialog renders no content", () => {
  renderDialog({ open: false });
  assert.equal(screen.queryByRole("dialog"), null);
});

test("an open save dialog shows its title, tabs and disabled save action", () => {
  renderDialog();
  assert.ok(screen.getByRole("dialog"));
  assert.ok(screen.getByText(nodeFlowEn.saveAssets.title));
  assert.ok(screen.getByRole("tab", { name: nodeFlowEn.saveAssets.personal }));
  assert.ok(screen.getByRole("tab", { name: nodeFlowEn.saveAssets.team }));
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.saveAssets.save }) as HTMLButtonElement)
      .disabled,
    true,
  );
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.saveAssets.newFolder }) as HTMLButtonElement)
      .disabled,
    true,
  );
});

test("the team tab explains that team saving is unavailable", () => {
  renderDialog();
  // Radix tabs need the pointer-down path in happy-dom before the click activates them.
  const teamTab = () => screen.getByRole("tab", { name: nodeFlowEn.saveAssets.team });
  const personalTab = () => screen.getByRole("tab", { name: nodeFlowEn.saveAssets.personal });
  fireEvent.mouseDown(teamTab());
  fireEvent.click(teamTab());
  assert.ok(screen.getByText(nodeFlowEn.saveAssets.teamUnavailable));
  assert.equal(teamTab().getAttribute("aria-selected"), "true");
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.saveAssets.save }) as HTMLButtonElement)
      .disabled,
    true,
  );
  fireEvent.mouseDown(personalTab());
  fireEvent.click(personalTab());
  assert.equal(personalTab().getAttribute("aria-selected"), "true");
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.saveAssets.save }) as HTMLButtonElement)
      .disabled,
    true,
  );
});

test("cancel closes the dialog", () => {
  renderDialog();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.saveAssets.cancel }));
  assert.deepEqual(calls, ["open:false"]);
});
