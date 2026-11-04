import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument, type NodeFlowNode } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowMediaPreview } = await import("./media-preview");
const { NodeFlowUIProvider } = await import("./context");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: string[] = [];
const media = {
  id: "media-1",
  url: "https://media.berryon.art/preview.png",
  width: 800,
  height: 400,
};

function makeNode(): NodeFlowNode {
  const node = createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    {
      id: "node-1",
      title: "Preview title",
      prompt: "p",
    },
  );
  node.media = media;
  node.resultPreview = { runId: "run-1", mediaId: media.id };
  return node;
}

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

function makeDocument(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  const node = makeNode();
  const owner = createNodeFlowDocument();
  owner.nodes.push(createNodeFlowNode("image", { x: 0, y: 0 }, { id: "owner", prompt: "p" }));
  const base = createNodeFlowRun(owner, "owner", PROJECT_ID);
  document.nodes.push(node);
  document.runs.push({
    ...base,
    id: "run-1",
    nodeId: node.id,
    status: "succeeded",
    results: [{ mediaId: media.id, mediaType: "image", url: media.url, width: 800, height: 400 }],
  } as never);
  node.resultHistory = [{ runId: "run-1", mediaIds: [media.id] }];
  return document;
}

function renderPreview(overrides: Record<string, unknown> = {}) {
  const document = (overrides.document as NodeFlowDocument | undefined) ?? makeDocument();
  const ui = {
    document,
    disabled: false,
    onApplyResult: (nodeId: string, runId: string, mediaId: string) => {
      calls.push(`apply:${nodeId}:${runId}:${mediaId}`);
      return true;
    },
    ...overrides,
  };
  return render(
    React.createElement(
      NodeFlowUIProvider,
      { value: ui as never },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowMediaPreview, {
          node: document.nodes[0],
          open: true,
          onOpenChange: (open: boolean) => calls.push(`open:${open}`),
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

test("open preview renders the media, title and resolution", () => {
  renderPreview();
  assert.ok(screen.getByRole("dialog"));
  const image = screen.getByRole("img", { name: "Preview title" }) as HTMLImageElement;
  assert.equal(image.getAttribute("src"), media.url);
  assert.match(screen.getByRole("dialog").textContent ?? "", /800 × 400/);
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.p1.backToCanvas }));
});

test("closing the preview calls onOpenChange(false)", () => {
  renderPreview();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.p1.backToCanvas }));
  assert.deepEqual(calls, ["open:false"]);
});

test("clicking the frame toggles the inspect/zoom state", () => {
  renderPreview();
  const frame = screen.getByRole("button", { name: nodeFlowEn.zoomIn });
  fireEvent.click(frame);
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.zoomOut }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.zoomOut }));
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.zoomIn }));
});

test("apply forwards the result identity and confirms visually", async () => {
  renderPreview();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.p1.preview.apply }));
  assert.deepEqual(calls, ["apply:node-1:run-1:media-1"]);
  const applied = await screen.findByText(nodeFlowEn.p1.preview.applied);
  assert.ok(applied);
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.p1.preview.applied }) as HTMLButtonElement)
      .disabled,
    true,
  );
});

test("a failed image load disables apply and offers a retry", async () => {
  renderPreview();
  const image = screen.getByRole("img", { name: "Preview title" });
  fireEvent.error(image);
  await waitFor(() =>
    assert.equal(
      (screen.getByRole("button", { name: nodeFlowEn.p1.preview.apply }) as HTMLButtonElement)
        .disabled,
      true,
    ),
  );
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.results.retry }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.results.retry }));
  // The retry keeps the error visible until the remounted image actually loads.
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.results.retry }));
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.p1.preview.apply }) as HTMLButtonElement)
      .disabled,
    true,
  );
  const retried = screen.getByRole("img", { name: "Preview title" });
  fireEvent.load(retried);
  await waitFor(() =>
    assert.equal(
      (screen.getByRole("button", { name: nodeFlowEn.p1.preview.apply }) as HTMLButtonElement)
        .disabled,
      false,
    ),
  );
});

test("disabled preview disables apply but leaves download enabled", () => {
  renderPreview({ disabled: true });
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.p1.preview.apply }) as HTMLButtonElement)
      .disabled,
    true,
  );
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.p1.tools.download }) as HTMLButtonElement)
      .disabled,
    false,
  );
});
