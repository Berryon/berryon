import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, render, renderHook, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { MemoryRouter } = await import("react-router");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { useAgentStore } = await import("@/stores/use-agent-store");
const { useAIStore } = await import("@/stores/use-ai-store");
const { ChatPanelComposer } = await import("./chat-panel-composer");

const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { canvas: {}, common: {}, projects: {} } } });

const originalProjectId = useAIStore.getState().projectId;
const originalEditor = useAgentStore.getState().editorRef;

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  useAIStore.setState({ projectId: originalProjectId });
  useAgentStore.setState({
    editorRef: originalEditor,
    composerDraft: "",
    pendingComposerReferences: [],
    pendingComposerSkill: null,
  });
});
after(() => dom.restore());

test("restoring a plain-text draft preserves both text and queued canvas references", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ success: true, data: { items: [], skills: [] } }),
  );
  const client = new QueryClient();
  t.after(() => client.clear());

  const projectId = "plain-draft-project";
  window.localStorage.setItem(`berryon-chat-draft:${projectId}`, "Keep this prompt");
  useAIStore.setState({ projectId });

  const editorStub = {
    getShape: (id: string) =>
      id === "shape:ref-1"
        ? {
            id: "shape:ref-1",
            type: "image",
            props: { assetId: "asset:1" },
            meta: { name: "Hero" },
          }
        : null,
    getShapeAncestors: () => [],
    getAsset: (id: string) =>
      id === "asset:1"
        ? { id: "asset:1", props: { src: "https://cdn.example.com/hero.png" } }
        : null,
    getCurrentPageShapesSorted: () => [],
    getSelectedShapeIds: () => [],
  } as unknown as Editor;

  useAgentStore.getState().setEditor(editorStub);
  useAgentStore.getState().requestComposerReference("shape:ref-1");

  const view = render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <I18nextProvider i18n={i18n}>
          <ChatPanelComposer />
        </I18nextProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );

  await waitFor(() => {
    const prose = view.container.querySelector(".ProseMirror");
    assert.ok(prose);
    assert.ok(prose.textContent?.includes("Keep this prompt"));
    assert.ok(prose.textContent?.includes("Hero"));
    assert.equal(useAgentStore.getState().pendingComposerReferences.length, 0);
  });
});

test("direct generation approves the displayed amount for a selected image and a sketch that uploads on send", async (t) => {
  const { useGenerationTaskStore } = await import("@/stores/use-generation-task-store");
  const { IMAGE_MODELS } = await import("@repo/shared");
  const { useChatDirectGenerationSend } = await import("./use-chat-direct-generation-send");
  const { serializeComposerDocument } = await import("./chat-composer-document");
  const original = useAgentStore.getState();
  const tasks = useGenerationTaskStore.getState();
  const client = new QueryClient();
  t.after(() => {
    client.clear();
    useAgentStore.setState(original, true);
    useGenerationTaskStore.setState(tasks, true);
  });
  const model = IMAGE_MODELS["nano-banana-2.1"];
  useAgentStore.setState({
    activeProjectId: null,
    chatComposerMode: "generate-image",
    directImageModel: model,
    directImageSize: "2K",
    addMessageSegments: () => "user-message",
    requestChatScrollToBottom: () => {},
  });
  const calls: unknown[] = [];
  useGenerationTaskStore.setState({
    submitImageTask: async (input, approved) => {
      calls.push({
        model: input.model,
        size: input.imageSize,
        images: input.referenceImages,
        approved,
      });
      return { id: "accepted" } as Awaited<ReturnType<typeof tasks.submitImageTask>>;
    },
  });
  const sketch = "sketch-shape:123";
  const photoUrl = "https://example.test/photo.png";
  const sketchUrl = "https://example.test/sketch.png";
  const snapshot = (uploaded: boolean) =>
    serializeComposerDocument({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Draw a forest" },
            { type: "composerReference", attrs: { id: sketch, url: uploaded ? sketchUrl : "" } },
            ...(uploaded
              ? [{ type: "composerReference", attrs: { id: "photo", url: photoUrl } }]
              : []),
          ],
        },
      ],
    });
  const { result } = renderHook(
    () =>
      useChatDirectGenerationSend({
        projectId: "project",
        editor: {} as Editor,
        moodboardId: null,
        references: snapshot(false).references,
        pendingReferences: [{ id: "photo", src: photoUrl, locked: false }],
      }),
    {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>
          <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
        </QueryClientProvider>
      ),
    },
  );
  assert.equal(result.current.approvedMicroUsd, 100_800);
  assert.equal(result.current.quoteMicroUsd(model), 100_800);
  assert.equal(await result.current.send(snapshot(true)), true);
  assert.deepEqual(calls, [
    { model: model.id, size: "2K", images: [sketchUrl, photoUrl], approved: 100_800 },
  ]);
});

test("an idle Muse composer refreshes at both boundaries and a captured send keeps its displayed cap", async (t) => {
  const { act } = await import("@testing-library/react");
  const { VIDEO_MODELS, MUSE_VIDEO_2_PROMO_START_MS, MUSE_VIDEO_2_PROMO_END_MS } = await import(
    "@repo/shared"
  );
  const { useGenerationTaskStore } = await import("@/stores/use-generation-task-store");
  const { useChatDirectGenerationSend } = await import("./use-chat-direct-generation-send");
  const { serializeComposerDocument } = await import("./chat-composer-document");
  const original = useAgentStore.getState();
  const tasks = useGenerationTaskStore.getState();
  const client = new QueryClient();
  t.after(() => {
    client.clear();
    useAgentStore.setState(original, true);
    useGenerationTaskStore.setState(tasks, true);
  });
  const model = VIDEO_MODELS["muse-video-2"];
  const caps: (number | undefined)[] = [];
  useAgentStore.setState({
    activeProjectId: null,
    chatComposerMode: "generate-video",
    directVideoModel: model,
    directVideoDuration: 5,
    directVideoResolution: "720p",
    addMessageSegments: () => "user-message",
    requestChatScrollToBottom: () => {},
  });
  useGenerationTaskStore.setState({
    submitVideoTask: async (_input, approved) => {
      caps.push(approved);
      return { id: "accepted" } as Awaited<ReturnType<typeof tasks.submitVideoTask>>;
    },
  });
  const snapshot = serializeComposerDocument({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Snow falls" }] }],
  });
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: MUSE_VIDEO_2_PROMO_START_MS - 1 });
  const { result, unmount } = renderHook(
    () =>
      useChatDirectGenerationSend({
        projectId: "project",
        editor: {} as Editor,
        moodboardId: null,
        references: [],
        pendingReferences: [],
      }),
    {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>
          <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
        </QueryClientProvider>
      ),
    },
  );
  assert.equal(result.current.approvedMicroUsd, 480_000);
  act(() => {
    t.mock.timers.tick(1);
  });
  assert.equal(result.current.approvedMicroUsd, 240_000);
  const captured = result.current.send;
  act(() => {
    t.mock.timers.tick(MUSE_VIDEO_2_PROMO_END_MS - MUSE_VIDEO_2_PROMO_START_MS);
  });
  assert.equal(result.current.approvedMicroUsd, 480_000);
  await captured(snapshot);
  await result.current.send(snapshot);
  assert.deepEqual(caps, [240_000, 480_000]);
  unmount();
});
