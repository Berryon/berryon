import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowResultsGallery } = await import("./results-gallery");
const { NodeFlowUIProvider } = await import("./context");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const calls: string[] = [];

function runWithResults(runId: string, media: { id: string; url: string }[]): NodeFlowRunRecord {
  const owner = createNodeFlowDocument();
  owner.nodes.push(createNodeFlowNode("image", { x: 0, y: 0 }, { id: "owner", prompt: "p" }));
  const base = createNodeFlowRun(owner, "owner", PROJECT_ID);
  return {
    ...base,
    id: runId,
    nodeId: "node-1",
    results: media.map((item) => ({ mediaId: item.id, mediaType: "image", url: item.url })),
  } as never;
}

function makeDocument(
  resultMedia: { id: string; url: string }[],
  extraRun = false,
): NodeFlowDocument {
  const node: NodeFlowNode = createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    { id: "node-1", title: "Result node", prompt: "p" },
  );
  const document = createNodeFlowDocument();
  document.nodes.push(node);
  document.runs.push(
    runWithResults("run-1", resultMedia.slice(0, 2)),
    ...(extraRun ? [runWithResults("run-2", resultMedia.slice(2, 4))] : []),
  );
  node.resultHistory = [
    { runId: "run-1", mediaIds: resultMedia.slice(0, 2).map((item) => item.id) },
    ...(extraRun
      ? [{ runId: "run-2", mediaIds: resultMedia.slice(2, 4).map((item) => item.id) }]
      : []),
  ];
  return document;
}

const media = [
  { id: "m1", url: "https://img.berryon.art/1.png" },
  { id: "m2", url: "https://img.berryon.art/2.png" },
  { id: "m3", url: "https://img.berryon.art/3.png" },
  { id: "m4", url: "https://img.berryon.art/4.png" },
];

function renderGallery(
  document: NodeFlowDocument,
  uiOverrides: Record<string, unknown> = {},
  propOverrides: Record<string, unknown> = {},
) {
  const ui = {
    document,
    openResultsNodeId: null,
    onOpenResults: (nodeId: string | null) => calls.push(`open:${nodeId}`),
    onApplyResult: (nodeId: string, runId: string, mediaId: string) => {
      calls.push(`apply:${nodeId}:${runId}:${mediaId}`);
      return true;
    },
    onSaveResult: (mediaId: string) => {
      calls.push(`save:${mediaId}`);
      return true;
    },
    onPreviewResult: () => {},
    onRestoreResultPreview: () => {},
    onSelectResult: (nodeId: string, runId: string, mediaId: string) => {
      calls.push(`select:${nodeId}:${runId}:${mediaId}`);
      return true;
    },
    ...uiOverrides,
  };
  return render(
    React.createElement(
      NodeFlowUIProvider,
      { value: ui as never },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowResultsGallery, {
          node: document.nodes[0],
          selected: true,
          disabled: false,
          size: { width: 120, height: 80 },
          ...propOverrides,
        } as never),
      ),
    ),
  );
}

/** Stateful openResultsNodeId so select-then-close behavior is observable. */
function renderGalleryStateful(document: NodeFlowDocument, initialOpen: string | null) {
  function Harness() {
    const [openResultsNodeId, setOpenResultsNodeId] = React.useState<string | null>(initialOpen);
    const ui = {
      document,
      openResultsNodeId,
      onOpenResults: (nodeId: string | null) => {
        calls.push(`open:${nodeId}`);
        setOpenResultsNodeId(nodeId);
      },
      onApplyResult: (nodeId: string, runId: string, mediaId: string) => {
        calls.push(`apply:${nodeId}:${runId}:${mediaId}`);
        return true;
      },
      onSaveResult: () => true,
      onPreviewResult: () => {},
      onRestoreResultPreview: () => {},
      onSelectResult: (nodeId: string, runId: string, mediaId: string) => {
        calls.push(`select:${nodeId}:${runId}:${mediaId}`);
        return true;
      },
    };
    return React.createElement(
      NodeFlowUIProvider,
      { value: ui as never },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowResultsGallery, {
          node: document.nodes[0],
          selected: true,
          disabled: false,
          size: { width: 120, height: 80 },
        } as never),
      ),
    );
  }
  return render(React.createElement(Harness));
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("selected node with multiple results shows the count toggle", () => {
  const document = makeDocument(media);
  renderGallery(document);
  const section = screen.getByRole("region", { name: nodeFlowEn.results.label });
  assert.ok(section);
  const toggle = screen.getByRole("button", { name: "Show 2 results" });
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  fireEvent.click(toggle);
  assert.deepEqual(calls, ["open:node-1"]);
});

test("open gallery shows batch paging for multiple runs", () => {
  const document = makeDocument(media, true);
  renderGallery(document, { openResultsNodeId: "node-1" });
  const toggle = screen.getByRole("button", { name: nodeFlowEn.results.collapse });
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  const batches = screen.getAllByRole("button", { name: /Batch \d/ });
  assert.equal(batches.length, 2);
  assert.equal(batches[0]?.getAttribute("aria-pressed"), "true");
  fireEvent.click(batches[1] as HTMLElement);
  const after = screen.getAllByRole("button", { name: /Batch \d/ });
  assert.equal(after[0]?.getAttribute("aria-pressed"), "false");
  assert.equal(after[1]?.getAttribute("aria-pressed"), "true");
});

test("open result tools apply and save the selected media", () => {
  const document = makeDocument(media);
  renderGallery(document, { openResultsNodeId: "node-1" });
  fireEvent.click(
    screen.getAllByRole("button", { name: nodeFlowEn.results.apply })[0] as HTMLElement,
  );
  fireEvent.click(screen.getAllByRole("button", { name: nodeFlowEn.saveResult })[0] as HTMLElement);
  assert.deepEqual(calls, ["apply:node-1:run-1:m1", "save:m1"]);
});

test("selecting a result closes the gallery", () => {
  const document = makeDocument(media);
  renderGalleryStateful(document, "node-1");
  assert.ok(screen.getByRole("button", { name: nodeFlowEn.results.collapse }));
  fireEvent.click(
    screen.getAllByRole("button", { name: nodeFlowEn.results.setPrimaryImage })[0] as HTMLElement,
  );
  assert.deepEqual(calls, ["select:node-1:run-1:m1", "open:null"]);
  assert.equal(screen.queryByRole("button", { name: nodeFlowEn.results.collapse }), null);
  assert.ok(screen.getByRole("button", { name: "Show 2 results" }));
});

test("disabled gallery disables the count toggle and tools", () => {
  const document = makeDocument(media);
  renderGallery(document, { openResultsNodeId: "node-1" }, { disabled: true });
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.results.collapse }) as HTMLButtonElement)
      .disabled,
    true,
  );
  assert.equal(
    (screen.getAllByRole("button", { name: nodeFlowEn.results.apply })[0] as HTMLButtonElement)
      .disabled,
    true,
  );
});

test("nodes with a single result render no gallery", () => {
  const document = makeDocument([media[0]]);
  const { container } = renderGallery(document);
  assert.equal(container.querySelector(".nf-results-gallery"), null);
});
