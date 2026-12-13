import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, render, waitFor } = await import("@testing-library/react");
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
