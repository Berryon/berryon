import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import type { NodeFlowRunRecord, NodeFlowVideoDraft } from "@repo/shared";
import { createNodeFlowDocument, type NodeFlowDocument, type NodeFlowNode } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";
import { getNodeFlowImageModelDefaults } from "@/lib/node-flow-image-models";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowComposer } = await import("./composer");
const { NodeFlowUIProvider } = await import("./context");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: string[] = [];

function videoNode(prompt = "A calm lake"): NodeFlowNode {
  const node = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    { id: "video-1", title: "Video", prompt },
  );
  node.draft.video = {
    model: "veo-3.1-fast-generate-preview",
    mode: "text",
    duration: 4,
    aspectRatio: "16:9",
  };
  return node;
}

function makeDocument(node: NodeFlowNode): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(node);
  return document;
}

function renderDocumentComposer(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  overrides: Record<string, unknown> = {},
) {
  const ui = {
    document,
    disabled: false,
    busy: false,
    planTier: "free",
    pollingError: null,
    imageDisplayZoom: 1,
    getImageModelDraft: (model: string, count: number) => {
      const defaults = getNodeFlowImageModelDefaults(model as never);
      return defaults ? { image: defaults, count } : null;
    },
    onSelectImageModel: () => {},
    onRun: (nodeId: string) => calls.push(`run:${nodeId}`),
    onCancel: (nodeId: string) => calls.push(`cancel:${nodeId}`),
    onPickReference: (nodeId: string) => calls.push(`pick:${nodeId}`),
    onDeleteEdge: (edgeId: string) => calls.push(`deleteEdge:${edgeId}`),
    onReorderReferences: () => {},
    onUpdateNode: () => true,
    onUpdateImageDraft: () => true,
    onOpenSubjectCreate: () => {},
    onUncommittedDraftChange: () => {},
    ...overrides,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        NodeFlowUIProvider,
        { value: ui as never },
        React.createElement(
          I18nextProvider,
          { i18n },
          React.createElement(NodeFlowComposer, { node } as never),
        ),
      ),
    ),
  );
}

function renderComposer(
  node: NodeFlowNode,
  overrides: Record<string, unknown> = {},
  runs: NodeFlowRunRecord[] = [],
) {
  const document = makeDocument(node);
  document.runs.push(...runs);
  return renderDocumentComposer(document, node, overrides);
}

function runButton() {
  return screen.getByRole("button", { name: /Generate · |Retry · |Recover submission/ });
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("video composer renders the prompt and a credit estimate", () => {
  const node = videoNode();
  const { container } = renderComposer(node);
  assert.ok(container.querySelector(".nf-composer"));
  const prompt = screen.getByRole("textbox", {
    name: nodeFlowEn.composer.videoPrompt,
  }) as HTMLTextAreaElement;
  assert.equal(prompt.value, "A calm lake");
  assert.match(runButton().getAttribute("aria-label") ?? "", /Generate · Est\. \d+ credits?/);
});

test("clicking run forwards the node id", () => {
  const node = videoNode();
  renderComposer(node);
  const run = runButton() as HTMLButtonElement;
  assert.equal(run.disabled, false);
  fireEvent.click(run);
  assert.deepEqual(calls, ["run:video-1"]);
});

test("an empty prompt disables run", () => {
  const node = videoNode("");
  renderComposer(node);
  assert.equal((runButton() as HTMLButtonElement).disabled, true);
});

test("busy state disables run and explains the busy hint", () => {
  const node = videoNode();
  const { container } = renderComposer(node, { busy: true });
  assert.equal((runButton() as HTMLButtonElement).disabled, true);
  assert.match(container.textContent ?? "", /One generation at a time/i);
});

test("disabled composers disable the prompt and run", () => {
  const node = videoNode();
  renderComposer(node, { disabled: true });
  assert.equal(
    (screen.getByRole("textbox", { name: nodeFlowEn.composer.videoPrompt }) as HTMLTextAreaElement)
      .disabled,
    true,
  );
  assert.equal((runButton() as HTMLButtonElement).disabled, true);
});

function baseUI(document: NodeFlowDocument) {
  return {
    document,
    disabled: false,
    busy: false,
    planTier: "free",
    pollingError: null,
    onRun: () => {},
    onCancel: () => {},
    onPickReference: () => {},
    onDeleteEdge: () => {},
    onReorderReferences: () => {},
    onUpdateNode: () => true,
    onUpdateImageDraft: () => true,
    onOpenSubjectCreate: () => {},
    onUncommittedDraftChange: () => {},
  };
}

test("text nodes show the disabled unavailable composer", () => {
  const document = createNodeFlowDocument();
  const node = createNodeFlowNode("text", { x: 0, y: 0 }, { id: "text-1", title: "Text" });
  document.nodes.push(node);
  const { container } = render(
    React.createElement(
      NodeFlowUIProvider,
      { value: baseUI(document) as never },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowComposer, { node } as never),
      ),
    ),
  );
  const prompt = container.querySelector("textarea") as HTMLTextAreaElement;
  assert.equal(prompt.getAttribute("aria-label"), nodeFlowEn.p1.textPrompt);
  assert.equal(prompt.disabled, true);
  const generate = [...container.querySelectorAll("button")].find((button) =>
    (button.getAttribute("aria-label") ?? "").startsWith("Generate"),
  );
  assert.ok(generate);
  assert.equal(generate.disabled, true);
});

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

function imageNode(count: 1 | 2 | 3 | 4 = 4): NodeFlowNode {
  return createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    { id: "image-1", title: "Image", prompt: "A red fox in snow", count },
  );
}

function runFor(node: NodeFlowNode, overrides: Partial<NodeFlowRunRecord> = {}): NodeFlowRunRecord {
  const run = createNodeFlowRun(makeDocument(node), node.id, PROJECT_ID);
  return { ...run, ...overrides };
}

function runResult(mediaId: string) {
  return { mediaId, mediaType: "image" as const, url: `https://example.com/${mediaId}.png` };
}

function withValues(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{{${key}}}`, value),
    template,
  );
}

function composerRoot(container: HTMLElement, nodeId: string): HTMLElement {
  const root = container.querySelector(`.nf-composer[data-node-id="${nodeId}"]`);
  assert.ok(root);
  return root as HTMLElement;
}

test("composer root exposes node id and an idle run state for browser acceptance", () => {
  const node = videoNode();
  const { container } = renderComposer(node);
  const root = composerRoot(container, "video-1");
  assert.equal(root.getAttribute("data-run-status"), "idle");
  assert.equal(root.getAttribute("data-run-error-code"), null);
});

test("a running run can request cancellation", () => {
  const node = videoNode();
  const run = runFor(node, {
    status: "running",
    taskId: "44444444-4444-4444-8444-444444444444",
  });
  renderComposer(node, {}, [run]);
  const cancel = screen.getByRole("button", { name: nodeFlowEn.cancelRun }) as HTMLButtonElement;
  assert.equal(cancel.disabled, false);
  fireEvent.click(cancel);
  assert.deepEqual(calls, ["cancel:video-1"]);
});

test("an active image run keeps its frozen settings and exposes cancel", () => {
  const node = imageNode(4);
  const run = runFor(node, {
    status: "queued",
    taskId: "55555555-5555-4555-8555-555555555555",
  });
  const { container } = renderComposer(node, {}, [run]);
  const root = composerRoot(container, "image-1");
  assert.equal(root.getAttribute("data-run-status"), "queued");
  const cancel = screen.getByRole("button", { name: nodeFlowEn.cancelRun }) as HTMLButtonElement;
  assert.equal(cancel.disabled, false);
  assert.equal((runButton() as HTMLButtonElement).disabled, true);
});

test("a cancelling run disables cancel and explains the pending stop", () => {
  const node = videoNode();
  const run = runFor(node, {
    status: "running",
    taskId: "44444444-4444-4444-8444-444444444444",
    cancelRequestedAt: "2026-10-19T10:00:00.000Z",
  });
  const { container } = renderComposer(node, {}, [run]);
  const root = composerRoot(container, "video-1");
  assert.equal(root.getAttribute("data-run-status"), "cancelling");
  const cancel = screen.getByRole("button", { name: nodeFlowEn.cancelRun }) as HTMLButtonElement;
  assert.equal(cancel.disabled, true);
  fireEvent.click(cancel);
  assert.deepEqual(calls, []);
  const hint = root.querySelector("[data-cancel-pending-hint]");
  assert.ok(hint);
  assert.equal(hint.textContent, nodeFlowEn.cancelRequested);
});

test("a partial image run keeps existing results and offers retry", () => {
  const node = imageNode(4);
  const run = runFor(node, {
    status: "succeeded",
    results: [
      runResult("11111111-1111-4111-8111-111111111111"),
      runResult("22222222-2222-4222-8222-222222222222"),
      runResult("33333333-3333-4333-8333-333333333333"),
    ],
  });
  const { container } = renderComposer(node, {}, [run]);
  const root = composerRoot(container, "image-1");
  assert.equal(root.getAttribute("data-run-status"), "partial");
  const hint = root.querySelector("[data-run-partial-hint]");
  assert.ok(hint);
  assert.equal(
    hint.textContent,
    withValues(nodeFlowEn.partialResultHint, { count: "3", requested: "4" }),
  );
  assert.match(runButton().getAttribute("aria-label") ?? "", /^Retry · /);
});

test("a failed run reports the error code and offers retry", () => {
  const node = videoNode();
  const run = runFor(node, {
    status: "failed",
    error: "The provider rejected this request.",
    errorCode: "provider_rejected",
  });
  const { container } = renderComposer(node, {}, [run]);
  const root = composerRoot(container, "video-1");
  assert.equal(root.getAttribute("data-run-status"), "failed");
  assert.equal(root.getAttribute("data-run-error-code"), "provider_rejected");
  const alert = screen.getByRole("alert");
  assert.equal(alert.textContent, "The provider rejected this request.");
  assert.equal(alert.getAttribute("data-run-error-code"), "provider_rejected");
  assert.equal((runButton() as HTMLButtonElement).disabled, false);
  assert.match(runButton().getAttribute("aria-label") ?? "", /^Retry · /);
});

test("a cancelled run offers retry instead of a fresh generate", () => {
  const node = videoNode();
  const run = runFor(node, { status: "cancelled" });
  const { container } = renderComposer(node, {}, [run]);
  assert.equal(composerRoot(container, "video-1").getAttribute("data-run-status"), "cancelled");
  assert.match(runButton().getAttribute("aria-label") ?? "", /^Retry · /);
});

test("an unconfirmed run keeps the recover action and hint", () => {
  const node = videoNode();
  const run = runFor(node, { status: "unknown" });
  const { container } = renderComposer(node, {}, [run]);
  const root = composerRoot(container, "video-1");
  assert.equal(root.getAttribute("data-run-status"), "unknown");
  assert.ok(root.querySelector("[data-recovery-hint]"));
  assert.match(runButton().getAttribute("aria-label") ?? "", /^Recover submission/);
});

const SEEDANCE_START_END: NodeFlowVideoDraft = {
  model: "seedance-2.0",
  mode: "start-end",
  duration: 5,
  aspectRatio: "16:9",
  resolution: "720p",
  audio: true,
};

/** Ordered image edges into the video node, matching the persisted start/end frame contract. */
function videoFramesDocument(
  settings: NodeFlowVideoDraft | undefined,
  frameCount: number,
): { document: NodeFlowDocument; node: NodeFlowNode } {
  const document = createNodeFlowDocument();
  for (let index = 0; index < frameCount; index++) {
    document.nodes.push(
      createNodeFlowNode(
        "image",
        { x: index * 200, y: 0 },
        {
          id: `image-${index + 1}`,
          title: `Frame ${index + 1}`,
          media: {
            id: `media-${index + 1}`,
            url: `https://img.berryon.ai/frame-${index + 1}.png`,
          },
        },
      ),
    );
    document.edges.push({
      id: `edge-${index + 1}`,
      source: `image-${index + 1}`,
      target: "video-1",
      order: index,
    });
  }
  const node = createNodeFlowNode(
    "video",
    { x: 680, y: 260 },
    { id: "video-1", title: "Video", prompt: "A calm lake", video: settings },
  );
  document.nodes.push(node);
  return { document, node };
}

test("start-end video composer renders the frame strip with acceptance hooks", () => {
  const { document, node } = videoFramesDocument(SEEDANCE_START_END, 2);
  const { container } = renderDocumentComposer(document, node);
  const root = composerRoot(container, "video-1");
  assert.equal(root.getAttribute("data-video-mode"), "start-end");
  assert.equal(root.getAttribute("data-video-audio"), "true");
  const strip = container.querySelector("[data-video-frame-count]");
  assert.ok(strip);
  assert.equal(strip.getAttribute("data-video-frame-count"), "2");
  assert.equal(strip.getAttribute("aria-label"), nodeFlowEn.video.frames);
  assert.equal(strip.querySelectorAll('[data-frame-role][data-filled="true"]').length, 2);
  assert.ok(strip.querySelector('[data-video-frame-action="swap"]'));
  assert.ok(strip.querySelector('[data-video-frame-remove="first"]'));
  assert.ok(strip.querySelector('[data-video-frame-remove="end"]'));
});

test("adding the end frame requests the canvas reference picker", () => {
  const { document, node } = videoFramesDocument(SEEDANCE_START_END, 1);
  const { container } = renderDocumentComposer(document, node);
  const strip = container.querySelector("[data-video-frame-count]") as HTMLElement;
  assert.equal(strip.getAttribute("data-video-frame-count"), "1");
  const addEnd = strip.querySelector('[data-video-frame-add="end"]') as HTMLButtonElement;
  assert.ok(addEnd);
  fireEvent.click(addEnd);
  assert.deepEqual(calls, ["pick:video-1"]);
});

test("removing a frame deletes its ordered edge", () => {
  const { document, node } = videoFramesDocument(SEEDANCE_START_END, 2);
  const { container } = renderDocumentComposer(document, node);
  fireEvent.click(
    container.querySelector('[data-video-frame-remove="first"]') as HTMLButtonElement,
  );
  assert.deepEqual(calls, ["deleteEdge:edge-1"]);
});

test("swapping frames reorders the first and end edge ids", () => {
  const { document, node } = videoFramesDocument(SEEDANCE_START_END, 2);
  const { container } = renderDocumentComposer(document, node, {
    onReorderReferences: (nodeId: string, activeEdgeId: string, overEdgeId: string) =>
      calls.push(`reorder:${nodeId}:${activeEdgeId}:${overEdgeId}`),
  });
  fireEvent.click(container.querySelector('[data-video-frame-action="swap"]') as HTMLButtonElement);
  assert.deepEqual(calls, ["reorder:video-1:edge-1:edge-2"]);
});

test("a video with a prompt and no chosen mode can generate from text without an input strip", () => {
  const { document, node } = videoFramesDocument(undefined, 0);
  const { container } = renderDocumentComposer(document, node);
  assert.equal(container.querySelector(".nf-reference-strip"), null);
  assert.equal(container.querySelector("[data-video-frame-count]"), null);
  const root = composerRoot(container, "video-1");
  assert.equal(root.getAttribute("data-video-mode"), "text");
  assert.equal(root.getAttribute("data-video-audio"), null);
  assert.equal((runButton() as HTMLButtonElement).disabled, false);
  assert.match(runButton().getAttribute("aria-label") ?? "", /Generate · Est\. \d+ credits?/);
});

test("an unconfigured video with a connected image shows the first-frame prompt", () => {
  const { document, node } = videoFramesDocument(undefined, 1);
  const { container } = renderDocumentComposer(document, node);
  assert.equal(composerRoot(container, "video-1").getAttribute("data-video-mode"), "first-frame");
  assert.equal(
    container.querySelector("[data-video-frame-count]")?.getAttribute("data-video-frame-count"),
    "1",
  );
  assert.equal((runButton() as HTMLButtonElement).disabled, false);
});

test("video reference mode keeps the reference strip instead of frame slots", () => {
  const { document, node } = videoFramesDocument({ ...SEEDANCE_START_END, mode: "reference" }, 2);
  const { container } = renderDocumentComposer(document, node);
  assert.equal(container.querySelector("[data-video-frame-count]"), null);
  const strip = container.querySelector(".nf-reference-strip") as HTMLElement;
  assert.ok(strip);
  assert.equal(strip.getAttribute("aria-label"), nodeFlowEn.composer.references);
});

test("first-frame video with no input offers the add-first action", () => {
  const { document, node } = videoFramesDocument(
    {
      model: "veo-3.1-fast-generate-preview",
      mode: "first-frame",
      duration: 4,
      aspectRatio: "16:9",
    },
    0,
  );
  const { container } = renderDocumentComposer(document, node);
  const strip = container.querySelector("[data-video-frame-count]") as HTMLElement;
  assert.ok(strip);
  assert.equal(strip.getAttribute("data-video-frame-count"), "0");
  assert.ok(strip.querySelector('[data-video-frame-add="first"]'));
  assert.equal(composerRoot(container, "video-1").getAttribute("data-video-audio"), null);
  assert.equal((runButton() as HTMLButtonElement).disabled, true);
  assert.equal(
    runButton().getAttribute("aria-label"),
    `Generate · ${nodeFlowEn.missingVideoInput}`,
  );
});

test("an active audio run displays its frozen audio setting", () => {
  const node = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "video-1",
      title: "Video",
      prompt: "A calm lake",
      video: {
        model: "seedance-2.0",
        mode: "text",
        duration: 5,
        aspectRatio: "16:9",
        resolution: "720p",
        audio: false,
      },
    },
  );
  const run = runFor(node, {
    status: "running",
    taskId: "66666666-6666-4666-8666-666666666666",
  });
  const { container } = renderComposer(node, {}, [run]);
  assert.equal(composerRoot(container, "video-1").getAttribute("data-video-audio"), "false");
  const params = screen.getByRole("button", { name: nodeFlowEn.video.parameters });
  assert.equal(params.getAttribute("data-video-audio-setting"), "off");
  assert.match(params.textContent ?? "", /Off/);
});

test("image composers keep the reference strip and no video hooks", () => {
  const node = imageNode(1);
  const { container } = renderComposer(node);
  const strip = container.querySelector(".nf-reference-strip") as HTMLElement;
  assert.ok(strip);
  assert.equal(strip.getAttribute("aria-label"), nodeFlowEn.composer.references);
  assert.equal(container.querySelector("[data-video-frame-count]"), null);
  const root = composerRoot(container, "image-1");
  assert.equal(root.getAttribute("data-video-mode"), null);
  assert.equal(root.getAttribute("data-video-audio"), null);
});
