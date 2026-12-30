import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { applyFlowFilmEdit, snapshotFlowFilm } from "@/lib/flow-agent-film";
import { createNodeFlowNode } from "@/lib/node-flow";
import { createNodeFlowHistory } from "@/lib/node-flow-history";
import { buildNodeFlowTimeline, updateNodeFlowTimelineShot } from "@/lib/node-flow-timeline";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/en/node-flow");
const { canvas } = await import("@/locales/en/canvas");
const { common } = await import("@/locales/en/common");
const { env } = await import("@/env");
const { getCurrentUserId } = await import("@/lib/auth-client");
const { DialogsProvider } = await import("@/components/common/dialogs");
const { useAgentStore } = await import("@/stores/use-agent-store");
const { NodeFlowAgentDrawer } = await import("./flow-agent-drawer");
const { FilmAgentHeader, NodeFlowFilmEditor } = await import("./film-editor");
await i18n.init({
  lng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { canvas, common, nodeFlow } },
});

Object.assign(env, { VITE_DEV_MOCK_SESSION: true });
const ownerId = getCurrentUserId()!;
const originalFetch = globalThis.fetch;
const run = {
  request: null,
  report: null,
  mode: "manual",
  billingEnabled: true,
  takeReport: () => {},
  awaitingNodeIds: () => new Set(),
} as unknown as FlowAgentRunController;

beforeEach(() => {
  globalThis.fetch = (async () =>
    Response.json({
      success: true,
      data: { messages: [], nextCursor: null, hasMore: false },
    })) as typeof fetch;
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  useAgentStore.setState({ activeProjectId: null, activeUserId: null, chatHistory: [] });
});
after(() => {
  globalThis.fetch = originalFetch;
  dom.restore();
});

function film(): NodeFlowDocument {
  let document = createNodeFlowDocument();
  for (const [index, id] of ["a", "b"].entries())
    document.nodes.push(
      createNodeFlowNode(
        "video",
        { x: index * 400, y: 0 },
        {
          id,
          title: `Shot ${id}`,
          media: { id, url: `https://cdn.test/${id}.mp4`, duration: 4 },
        },
      ),
    );
  document.nodes.push(
    createNodeFlowNode(
      "audio",
      { x: 0, y: 400 },
      {
        id: "voice",
        title: "Voice a",
        prompt: "Milk goes in",
        audio: { mode: "voice", model: "minimax-speech-2.8", voiceId: "Calm_Woman", speed: 1 },
        media: { id: "v", url: "https://cdn.test/voice.mp3", duration: 5 },
      },
    ),
  );
  document = updateNodeFlowTimelineShot(document, "a", {
    narration: "Milk goes in",
    voiceoverNodeId: "voice",
  });
  return updateNodeFlowTimelineShot(document, "b", { narration: "Come in" });
}

function setup({
  initial = film(),
  requested,
  side = "left" as "left" | "right",
}: {
  initial?: NodeFlowDocument;
  requested?: [string, string][];
  side?: "left" | "right";
} = {}) {
  let document = initial;
  const history = createNodeFlowHistory();
  const reported: (string | undefined)[] = [];
  const canvasKeys: string[] = [];
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let refresh = () => {};
  const edit = (next: NodeFlowDocument, group?: string) => {
    if (next === document) return false;
    history.record(document, next, group);
    document = next;
    refresh();
    return true;
  };
  function Host() {
    const [open, setOpen] = React.useState(false);
    const [agentOpen, setAgentOpen] = React.useState(true);
    const [, bump] = React.useReducer((value: number) => value + 1, 0);
    refresh = bump;
    React.useEffect(() => {
      const listen = (event: KeyboardEvent) => canvasKeys.push(event.key);
      window.addEventListener("keydown", listen);
      return () => window.removeEventListener("keydown", listen);
    }, []);
    const editor = {
      commit: (update: (value: NodeFlowDocument) => NodeFlowDocument, group?: string) =>
        edit(update(document), group),
      undo: () => {
        document = history.undo(document);
        bump();
      },
      redo: () => {
        document = history.redo(document);
        bump();
      },
      undoGroup: history.currentGroup(),
      canUndo: history.canUndo(),
      canRedo: history.canRedo(),
      selectedIds: [],
      selectedEdges: [],
      nodes: [],
      addNode: () => undefined,
      onNodesChange: () => {},
      onEdgesChange: () => {},
      getNewNodeDraft: () => ({}),
      graph: { fitView: async () => true } as never,
    };
    return (
      <>
        <button type="button" data-open onClick={() => setOpen(true)}>
          Film
        </button>
        <NodeFlowAgentDrawer
          projectId="11111111-1111-4111-8111-111111111111"
          ownerId={ownerId}
          nodeCount={document.nodes.length}
          readDocument={() => document}
          run={run}
          open={agentOpen}
          side={side}
          onClose={() => setAgentOpen(false)}
          editor={editor}
          header={open ? <FilmAgentHeader onBack={() => setOpen(false)} /> : <span>Menu</span>}
          film={open ? {} : undefined}
        />
        <NodeFlowFilmEditor
          open={open}
          onOpenChange={setOpen}
          document={document}
          editor={editor}
          ownerId={ownerId}
          locked={false}
          name="Coffee"
          agentOpen={agentOpen}
          agentSide={side}
          onOpenAgent={() => setAgentOpen(true)}
          onSelectedShotChange={(id) => reported.push(id)}
          onRequestVoice={requested ? (shotId, text) => requested.push([shotId, text]) : undefined}
        />
      </>
    );
  }
  const view = render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <DialogsProvider>
          <Host />
        </DialogsProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  const find = (selector: string) => window.document.querySelector<HTMLElement>(selector);
  const get = (selector: string) => {
    const element = find(selector);
    assert.ok(element, selector);
    return element;
  };
  const open = () => {
    const button = get("[data-open]");
    button.focus();
    fireEvent.click(button);
  };
  return { ...view, open, find, get, edit, read: () => document, reported, canvasKeys };
}

test("opening and closing the film keeps the same Agent panel element and draft", async () => {
  const { open, get, find } = setup();
  await waitFor(() => get('[data-agent-composer-input][contenteditable="true"]'));
  const drawer = get("[data-flow-agent-drawer]");
  const input = get("[data-agent-composer-input]");
  act(() => useAgentStore.getState().setComposerDraft("Make it faster"));
  await waitFor(() => assert.equal(input.textContent, "Make it faster"));
  open();
  assert.ok(find("[data-film-layer]"));
  assert.equal(get("[data-flow-agent-drawer]"), drawer);
  assert.equal(get("[data-agent-composer-input]"), input);
  assert.equal(input.textContent, "Make it faster");
  assert.ok(drawer.querySelector("[data-film-back]"));
  fireEvent.click(get("[data-film-back]"));
  assert.equal(find("[data-film-layer]"), null);
  assert.equal(get("[data-flow-agent-drawer]"), drawer);
  assert.equal(get("[data-agent-composer-input]"), input);
  assert.equal(window.document.activeElement, get("[data-open]"));
});

test("the film is a labelled region that takes focus and gives it back", () => {
  const { open, get, find } = setup();
  open();
  const layer = get("[data-film-layer]");
  assert.equal(layer.tagName, "SECTION");
  assert.equal(layer.getAttribute("aria-label"), "Film");
  const workspace = get("[data-film-workspace]");
  assert.equal(window.document.activeElement, workspace);
  fireEvent.keyDown(workspace, { key: "Escape", repeat: true });
  assert.ok(find("[data-film-layer]"));
  fireEvent.keyDown(workspace, { key: "Escape" });
  assert.equal(find("[data-film-layer]"), null);
  assert.equal(window.document.activeElement, get("[data-open]"));
});

test("Escape in the Agent panel, a menu or the narration does not close the film", async () => {
  const { open, get, find } = setup();
  await waitFor(() => get('[data-agent-composer-input][contenteditable="true"]'));
  open();
  fireEvent.keyDown(get("[data-agent-composer-input]"), { key: "Escape" });
  assert.ok(find("[data-film-layer]"));

  const menu = get("[data-film-voice-menu]");
  fireEvent.keyDown(menu, { key: "Enter" });
  fireEvent.keyDown(get('[role="menu"]'), { key: "Escape" });
  assert.equal(find('[role="menu"]'), null);
  assert.ok(find("[data-film-layer]"));

  const narration = get("[data-timeline-narration]");
  narration.focus();
  fireEvent.keyDown(narration, { key: "Escape", isComposing: true, keyCode: 229 });
  fireEvent.keyDown(narration, { key: "Escape" });
  assert.ok(find("[data-film-layer]"));
  assert.equal(window.document.activeElement, get("[data-film-workspace]"));
});

test("the Agent panel can be collapsed and reopened from the film header", () => {
  for (const side of ["left", "right"] as const) {
    const { open, get, find } = setup({ side });
    open();
    assert.equal(find("[data-film-open-agent]"), null);
    assert.equal(!!find("[data-film-close]"), side === "right");
    fireEvent.click(get('[data-agent-panel] button[aria-label^="Close panel"]'));
    assert.equal(find("[data-flow-agent-drawer]"), null);
    assert.ok(find("[data-film-close]"));
    fireEvent.click(get("[data-film-open-agent]"));
    assert.equal(get("[data-flow-agent-drawer]").getAttribute("data-agent-panel"), side);
    cleanup();
  }
});

test("only a shot the user picked is reported, and it clears with the film", () => {
  const { open, get, reported } = setup();
  open();
  assert.equal(reported.at(-1), undefined);
  fireEvent.click(get('[data-film-voice="b"]'));
  assert.equal(reported.at(-1), "b");
  assert.equal(get('[data-film-clip="b"]').getAttribute("aria-pressed"), "true");
  fireEvent.click(get("[data-film-settings]"));
  assert.equal(reported.at(-1), undefined);
  fireEvent.click(get('[data-film-clip="a"]'));
  assert.equal(reported.at(-1), "a");
  fireEvent.keyDown(get("[data-film-workspace]"), { key: "Escape" });
  assert.equal(reported.at(-1), undefined);
});

test("the voice lane marks a cut voice and says by how much", () => {
  const { open, get, find } = setup();
  open();
  const cut = get('[data-film-voice="a"]');
  assert.ok(cut.querySelector("[data-film-voice-cut]"));
  assert.match(cut.getAttribute("aria-label") ?? "", /1\.2 s longer/);
  assert.ok(cut.querySelector('[data-film-waveform="flat"]'));
  const text = get('[data-film-voice="b"]');
  assert.equal(text.dataset.state, "text");
  assert.equal(text.querySelector("[data-film-waveform]"), null);
  assert.equal(find('[data-film-voice="b"] [data-film-voice-cut]'), null);
});

test("edited words offer a new voice at its price, and only with a handler", () => {
  const requested: [string, string][] = [];
  const { open, get, find } = setup({ requested });
  open();
  assert.equal(find("[data-film-voice-stale]"), null);
  assert.equal(find("[data-film-request-voice]"), null);
  fireEvent.change(get("[data-timeline-narration]"), { target: { value: "Slowly, milk goes in" } });
  assert.ok(find("[data-film-voice-stale]"));
  assert.match(get("[data-film-request-voice]").textContent ?? "", /^Update voiceover/);
  fireEvent.click(get("[data-film-request-voice]"));
  fireEvent.click(get('[data-film-voice="b"]'));
  assert.match(get("[data-film-request-voice]").textContent ?? "", /^Generate voiceover/);
  fireEvent.click(get("[data-film-request-voice]"));
  assert.deepEqual(requested, [
    ["a", "Slowly, milk goes in"],
    ["b", "Come in"],
  ]);
  cleanup();

  const plain = setup();
  plain.open();
  fireEvent.click(plain.get('[data-film-voice="b"]'));
  assert.equal(plain.find("[data-film-request-voice]"), null);
});

test("undo and redo in the film also cover changes made by the Agent", () => {
  const { open, get, edit, read } = setup();
  open();
  const outcome = applyFlowFilmEdit(
    read(),
    { shots: [{ nodeId: "b" }], captions: false } as never,
    snapshotFlowFilm(read())!.revision,
  );
  assert.ok("document" in outcome, JSON.stringify(outcome));
  act(() => {
    edit(outcome.document, "flow-agent:run");
  });
  const shots = () => buildNodeFlowTimeline(read()).shots.map(({ nodeId }) => nodeId);
  assert.deepEqual(shots(), ["b"]);
  fireEvent.click(get('[data-film-layer] button[aria-label="Undo"]'));
  assert.deepEqual(shots(), ["a", "b"]);
  assert.notEqual(buildNodeFlowTimeline(read()).captions, false);
  fireEvent.keyDown(get("[data-film-workspace]"), { key: "z", metaKey: true, shiftKey: true });
  assert.deepEqual(shots(), ["b"]);
});

test("film settings are stored in the document", () => {
  const { open, get, read } = setup();
  open();
  fireEvent.click(get("[data-film-settings]"));
  fireEvent.click(get('[data-film-layer] [role="switch"]'));
  fireEvent.change(get('[data-film-volume="shotAudioVolume"]'), { target: { value: "20" } });
  assert.equal(read().timeline?.captions, false);
  assert.equal(read().timeline?.audio?.shotAudioVolume, 0.2);
});

test("exporting with unfinished sounds asks first", async () => {
  const initial = film();
  const { open, get, find, findByRole } = setup({
    initial: {
      ...initial,
      nodes: initial.nodes.map((node) => (node.id === "voice" ? { ...node, media: null } : node)),
    },
  });
  open();
  assert.equal(get('[data-film-voice="a"]').dataset.state, "pending");
  fireEvent.keyDown(get('[data-editor-handoff] [aria-haspopup="menu"]'), { key: "Enter" });
  await act(async () => {
    fireEvent.click(get('[data-editor-handoff-fcpxml="true"]'));
  });
  const dialog = await findByRole("alertdialog");
  assert.match(dialog.textContent ?? "", /1 sound is not ready yet/);
  assert.match(dialog.textContent ?? "", /Export anyway/);
  fireEvent.keyDown(dialog, { key: "Escape" });
  await waitFor(() => assert.equal(find('[role="alertdialog"]'), null));
  assert.ok(find("[data-film-layer]"));
  assert.equal(find("[data-editor-handoff-cancel]"), null);
});

test("keys pressed after focus is lost reach the film, never the canvas", () => {
  const { open, find, read, canvasKeys } = setup();
  open();
  (window.document.activeElement as HTMLElement).blur();
  assert.equal(window.document.activeElement, window.document.body);
  canvasKeys.length = 0;
  fireEvent.keyDown(window.document.body, { key: "Delete" });
  assert.deepEqual(
    buildNodeFlowTimeline(read()).shots.map(({ nodeId }) => nodeId),
    ["b"],
  );
  assert.equal(read().nodes.length, 3);
  (window.document.activeElement as HTMLElement).blur();
  fireEvent.keyDown(window.document.body, { key: "Escape" });
  assert.equal(find("[data-film-layer]"), null);
});

test("timeline thumbnails and the next clip wait for the clip on screen", async () => {
  const create = window.document.createElement.bind(window.document);
  const created: HTMLVideoElement[] = [];
  window.document.createElement = ((tag: string, options?: ElementCreationOptions) => {
    const element = create(tag, options);
    if (tag === "video") created.push(element as HTMLVideoElement);
    return element;
  }) as typeof window.document.createElement;
  try {
    const { open, get } = setup();
    open();
    const thumbnails = () => created.filter((video) => !video.isConnected && video.src);
    await act(() => new Promise((resolve) => setTimeout(resolve, 180)));
    assert.equal(thumbnails().length, 0);
    assert.equal(get('video[data-source^="b:"]').getAttribute("preload"), "none");
    fireEvent.error(get('video[data-source^="a:"]'));
    await waitFor(() => assert.equal(thumbnails().length, 2));
    assert.equal(get('video[data-source^="b:"]').getAttribute("preload"), "auto");
  } finally {
    window.document.createElement = create;
  }
});
