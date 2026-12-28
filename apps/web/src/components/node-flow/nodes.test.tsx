import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import {
  createNodeFlowDocument,
  generateVideoSchema,
  type NodeFlowNode,
  type NodeFlowRunRecord,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";
import type { NodeFlowUIContextValue } from "./context";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { ReactFlowProvider } = await import("@xyflow/react");
const i18next = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { nodeFlow: nodeFlowZh } = await import("@/locales/zh-CN/node-flow");
const { NodeFlowUIProvider } = await import("./context");
const { FlowIcon } = await import("./flow-icons");
const { NODE_FLOW_NODE_TYPES, resolveAudioNodeError } = await import("./nodes");

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";

function audioRun(options: {
  status?: NodeFlowRunRecord["status"];
  taskId?: string | null;
  error?: string | null;
  errorCode?: string;
}): NodeFlowRunRecord {
  const input = generateVideoSchema.parse({ projectId: PROJECT_ID, prompt: "Audio narrator" });
  return {
    id: crypto.randomUUID(),
    nodeId: "audio-1",
    inputs: [],
    taskId: options.taskId === undefined ? "task-1" : options.taskId,
    status: options.status ?? "failed",
    results: [],
    error: options.error ?? null,
    ...(options.errorCode !== undefined ? { errorCode: options.errorCode } : {}),
    request: { kind: "video", input },
  };
}

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: {
    en: { nodeFlow: nodeFlowEn },
    "zh-CN": { nodeFlow: nodeFlowZh },
  },
});

afterEach(cleanup);
after(() => {
  dom.restore();
});

function renderNode(node: NodeFlowNode, ui: Partial<NodeFlowUIContextValue> = {}, selected = true) {
  const doc = createNodeFlowDocument();
  doc.nodes = [node];
  const NodeComponent = NODE_FLOW_NODE_TYPES[node.type];
  return render(
    <I18nextProvider i18n={i18n}>
      <ReactFlowProvider
        initialNodes={[
          {
            id: node.id,
            type: node.type,
            position: { x: 0, y: 0 },
            selected,
            data: { displayNode: node },
          },
        ]}
      >
        <NodeFlowUIProvider
          value={{
            document: doc,
            disabled: false,
            busy: false,
            pollingError: null,
            imageDisplayZoom: 1,
            onImageLoad: () => false,
            onUpdateNode: () => false,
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
            ...ui,
          }}
        >
          <NodeComponent
            id={node.id}
            type={node.type}
            data={{ displayNode: node }}
            selected={selected}
            dragging={false}
            zIndex={0}
            selectable
            deletable
            draggable
            isConnectable
            positionAbsoluteX={0}
            positionAbsoluteY={0}
          />
        </NodeFlowUIProvider>
      </ReactFlowProvider>
    </I18nextProvider>,
  );
}

test("resolveAudioNodeError returns undefined unless run failed", () => {
  const t = (key: string) => i18n.t(key);
  const exists = (key: string) => i18n.exists(`nodeFlow:${key}`);

  assert.equal(resolveAudioNodeError(undefined, t, exists), undefined);
  assert.equal(resolveAudioNodeError(audioRun({ status: "running" }), t, exists), undefined);
  assert.equal(resolveAudioNodeError(audioRun({ status: "succeeded" }), t, exists), undefined);
});

test("resolveAudioNodeError maps errorCode across locales without leaking raw server error text", async () => {
  const t = (key: string) => i18n.t(key);
  const exists = (key: string) => i18n.exists(`nodeFlow:${key}`);
  const failedRun = audioRun({
    status: "failed",
    taskId: "task-1",
    errorCode: "PROVIDER_CONTENT_POLICY",
    error: "你的请求未通过内容安全审核（本次仅收输入费不收输出费）",
  });

  await i18n.changeLanguage("en");
  assert.equal(resolveAudioNodeError(failedRun, t, exists), nodeFlowEn.errors.contentPolicy);

  await i18n.changeLanguage("zh-CN");
  const zhText = resolveAudioNodeError(failedRun, t, exists);
  assert.equal(zhText, nodeFlowZh.errors.contentPolicy);
  assert.doesNotMatch(zhText ?? "", /仅收输入费/);

  const opaqueRun = audioRun({
    status: "failed",
    taskId: "task-2",
    errorCode: "provider_failed",
    error: "APIMart raw error prose",
  });
  const opaqueText = resolveAudioNodeError(opaqueRun, t, exists);
  assert.equal(opaqueText, nodeFlowZh.errors.failed);
  assert.doesNotMatch(opaqueText ?? "", /APIMart/);
  await i18n.changeLanguage("en");
});

test("resolveAudioNodeError falls back safely for client errors without taskId", () => {
  const t = (key: string) => i18n.t(key);
  const exists = (key: string) => i18n.exists(`nodeFlow:${key}`);

  const clientKeyed = audioRun({
    status: "failed",
    taskId: null,
    error: "audio.error",
  });
  assert.equal(resolveAudioNodeError(clientKeyed, t, exists), nodeFlowEn.audio.error);

  const clientArbitrary = audioRun({
    status: "failed",
    taskId: null,
    error: "Unhandled upstream string",
  });
  assert.equal(resolveAudioNodeError(clientArbitrary, t, exists), nodeFlowEn.audioNode.failed);
});

test("image-title icon renders the image glyph instead of the text glyph", () => {
  const imageTitle = render(<FlowIcon name="image-title" />).container.querySelector("svg");
  cleanup();
  const nodeImage = render(<FlowIcon name="node-image" />).container.querySelector("svg");
  cleanup();
  const nodeText = render(<FlowIcon name="node-text" />).container.querySelector("svg");
  assert.ok(imageTitle);
  assert.ok(nodeImage);
  assert.ok(nodeText);
  assert.equal(imageTitle.innerHTML, nodeImage.innerHTML);
  assert.notEqual(imageTitle.innerHTML, nodeText.innerHTML);
});

test("uploaded video and image nodes render distinct replace labels across locales", async () => {
  const uploadedImage = createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    {
      id: "img-upload",
      title: "Uploaded Photo",
      media: { id: "m-img", url: "https://img.berryon.ai/photo.png" },
    },
  );
  const uploadedVideo = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "vid-upload",
      title: "Uploaded Clip",
      media: { id: "m-vid", url: "https://img.berryon.ai/clip.mp4", duration: 5 },
    },
  );

  await i18n.changeLanguage("en");
  const enImage = renderNode(uploadedImage);
  assert.equal(enImage.getAllByRole("button", { name: nodeFlowEn.composer.replace }).length, 1);
  cleanup();

  const enVideo = renderNode(uploadedVideo);
  assert.equal(
    enVideo.getAllByRole("button", { name: nodeFlowEn.composer.replaceVideo }).length,
    1,
  );
  cleanup();

  await i18n.changeLanguage("zh-CN");
  const zhImage = renderNode(uploadedImage);
  assert.equal(zhImage.getAllByRole("button", { name: nodeFlowZh.composer.replace }).length, 1);
  cleanup();

  const zhVideo = renderNode(uploadedVideo);
  assert.equal(
    zhVideo.getAllByRole("button", { name: nodeFlowZh.composer.replaceVideo }).length,
    1,
  );
  cleanup();
  await i18n.changeLanguage("en");
});

test("a running clip keeps its own shape and shows its status in words", () => {
  const clip = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "clip",
      title: "Shot 1",
      video: { model: "muse-video-2", mode: "text", duration: 5, aspectRatio: "9:16" },
    },
  );
  const view = renderNode(clip, { nodeActivity: () => "queued" });
  const frame = view.getByRole("region", { name: "Shot 1" });
  assert.equal(frame.style.width, "250px");
  assert.equal(frame.style.height, "444px");
  assert.equal(
    view
      .getByText(nodeFlowEn.status.queued)
      .closest("[data-run-status]")
      ?.getAttribute("data-run-status"),
    "queued",
  );
  assert.equal(view.queryByRole("button", { name: nodeFlowEn.p1.upload }), null);
});

test("an empty frame shows the prompt it was planned with", () => {
  const planned = createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    { id: "plan", title: "Shot 2", prompt: "A cup of coffee at dawn" },
  );
  assert.ok(renderNode(planned, {}, false).getByText("A cup of coffee at dawn"));
});

test("Enter on a node title renames it and Escape keeps the old name", () => {
  const titles: unknown[] = [];
  const node = createNodeFlowNode(
    "text",
    { x: 0, y: 0 },
    { id: "note", title: "Brief", text: "Hi" },
  );
  const view = renderNode(node, {
    onUpdateNode: (_id, update) => {
      titles.push(update.title);
      return true;
    },
  });
  const rename = (value: string, key: string) => {
    fireEvent.click(view.getByRole("button", { name: "Brief" }), { detail: 0 });
    const input = view.getByRole("textbox", { name: nodeFlowEn.media.rename });
    fireEvent.change(input, { target: { value } });
    fireEvent.keyDown(input, { key });
  };
  rename("Ignored", "Escape");
  assert.deepEqual(titles, []);
  rename("Script", "Enter");
  assert.deepEqual(titles, ["Script"]);
});
