import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import {
  createNodeFlowDocument,
  type FlowTextGenerateRequest,
  type NodeFlowDocument,
  type NodeFlowNode,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";

import { nodeFlowAi } from "@/locales/en/node-flow-ai";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent, waitFor } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { NodeFlowUIProvider } = await import("./context");
const { NodeFlowTextAiPanel } = await import("./text-ai-panel");
await i18n.init({ lng: "en", resources: { en: { nodeFlow: nodeFlowAi } } });

afterEach(cleanup);
after(() => dom.restore());

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";

function renderPanel(options: {
  selfHostMode?: boolean;
  document: NodeFlowDocument;
  textNode: NodeFlowNode;
  requests: FlowTextGenerateRequest[];
  updates: Array<{ nodeId: string; text?: string }>;
}) {
  return render(
    <I18nextProvider i18n={i18n}>
      <NodeFlowUIProvider
        value={{
          projectId: PROJECT_ID,
          document: options.document,
          disabled: false,
          busy: false,
          pollingError: null,
          imageDisplayZoom: 1,
          onImageLoad: () => false,
          onUpdateNode: (nodeId, update) => {
            options.updates.push({ nodeId, text: update.text });
            return true;
          },
          onUpdateImageDraft: () => {},
          onSelectImageModel: () => {},
          getImageModelDraft: () => null,
          onBranch: () => {},
          onOpenCreateMenu: () => {},
          onUploadMedia: () => {},
          onResizeNode: () => {},
          onLayoutNodes: () => false,
          onChooseAsset: () => {},
          onDuplicate: () => {},
          onDelete: () => {},
          onDeleteEdge: () => {},
          referencePickTarget: null,
          onPickReference: () => {},
          onReorderReferences: () => {},
          onUncommittedDraftChange: () => {},
          onRun: () => {},
          onCancel: () => {},
          onSaveResult: () => {},
          onSaveNodes: () => {},
          openResultsNodeId: null,
          onOpenResults: () => {},
          onSelectResult: () => false,
          onApplyResult: () => false,
          onPreviewResult: () => false,
          onRestoreResultPreview: () => false,
        }}
      >
        <NodeFlowTextAiPanel
          node={options.textNode}
          selfHostMode={options.selfHostMode ?? false}
          generateText={async (input) => {
            options.requests.push(input);
            return { text: "Generated caption from image", mode: input.mode };
          }}
        />
      </NodeFlowUIProvider>
    </I18nextProvider>,
  );
}

test("quick actions show the full text price and wait for explicit submission with upstream images", async () => {
  const doc = createNodeFlowDocument();
  const imageNode = createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    {
      id: "img-1",
      media: { id: "m1", url: "https://img.berryon.ai/hero.png" },
    },
  );
  const textNode = createNodeFlowNode("text", { x: 350, y: 0 }, { id: "txt-1", text: "" });
  doc.nodes = [imageNode, textNode];
  doc.edges = [{ id: "e-img-txt", source: "img-1", target: "txt-1" }];

  const requests: FlowTextGenerateRequest[] = [];
  const updates: Array<{ nodeId: string; text?: string }> = [];
  const { container } = renderPanel({ document: doc, textNode, requests, updates });

  const choose = (action: string) =>
    fireEvent.click(container.querySelector(`[data-text-action="${action}"]`)!);
  const submit = () =>
    container.querySelector("[data-composer-price]")!.parentElement!.querySelector("button")!;
  assert.equal(container.querySelector("[data-text-ai-composer]"), null);
  choose("expand");
  assert.equal(requests.length, 0);
  assert.equal(container.querySelector("[data-composer-price]")?.textContent, "$0.004");
  fireEvent.click(submit());

  await waitFor(() => {
    assert.equal(requests.length, 1);
  });
  assert.deepEqual(requests[0]?.upstreamImages, ["https://img.berryon.ai/hero.png"]);
  assert.equal(requests[0]?.approvedMicroUsd, 3600);
  assert.equal(requests[0]?.mode, "expand");
  await waitFor(() =>
    assert.deepEqual(updates, [{ nodeId: "txt-1", text: "Generated caption from image" }]),
  );

  choose("write");
  const textarea = container.querySelector("textarea")!;
  assert.equal(textarea.value, "");
  assert.equal(submit().disabled, true);
  fireEvent.change(textarea, { target: { value: "Describe camera and lighting" } });
  fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });
  fireEvent.keyDown(textarea, { key: "Enter", isComposing: true, keyCode: 229 });
  assert.equal(requests.length, 1);
  fireEvent.keyDown(textarea, { key: "Enter" });

  await waitFor(() => {
    assert.equal(requests.length, 2);
  });
  assert.equal(requests[1]?.instruction, "Describe camera and lighting");
  assert.equal(requests[1]?.approvedMicroUsd, 3600);
  assert.deepEqual(requests[1]?.upstreamImages, ["https://img.berryon.ai/hero.png"]);
});

test("self-host text generation omits Cloud pricing and accepts text without images", async () => {
  const doc = createNodeFlowDocument();
  const textNode = createNodeFlowNode("text", { x: 0, y: 0 }, { id: "txt-solo", text: "" });
  doc.nodes = [textNode];

  const requests: FlowTextGenerateRequest[] = [];
  const updates: Array<{ nodeId: string; text?: string }> = [];
  const { container } = renderPanel({
    document: doc,
    textNode,
    requests,
    updates,
    selfHostMode: true,
  });

  assert.doesNotMatch(container.textContent ?? "", /\$/);
  fireEvent.click(container.querySelector('[data-text-action="rewrite"]')!);
  assert.equal(requests.length, 0);
  assert.equal(container.querySelector("[data-composer-price]"), null);
  fireEvent.keyDown(container.querySelector("textarea")!, { key: "Enter" });
  await waitFor(() => assert.equal(updates.length, 1));
  assert.deepEqual(requests[0].upstreamImages, []);
  assert.equal("approvedMicroUsd" in requests[0], false);
});

test("Cloud text in the desktop app is charged by usage, without a fixed price", async () => {
  const { installDesktopAccount, signedInAccount } = await import(
    "@/lib/desktop-account-test-harness"
  );
  const desktop = installDesktopAccount(signedInAccount);
  desktop.publish(signedInAccount);
  try {
    const doc = createNodeFlowDocument();
    const textNode = createNodeFlowNode("text", { x: 0, y: 0 }, { id: "txt-cloud", text: "" });
    doc.nodes = [textNode];
    const requests: FlowTextGenerateRequest[] = [];
    const { container } = renderPanel({
      document: doc,
      textNode,
      requests,
      updates: [],
      selfHostMode: true,
    });
    fireEvent.click(container.querySelector('[data-text-action="rewrite"]')!);
    assert.match(container.textContent ?? "", /Charged by usage|textAi\.usageBased/);
    assert.equal(container.querySelector("[data-composer-price]"), null);
    fireEvent.keyDown(container.querySelector("textarea")!, { key: "Enter" });
    await waitFor(() => assert.equal(requests.length, 1));
    assert.equal("approvedMicroUsd" in requests[0], false);
  } finally {
    desktop.remove();
  }
});
