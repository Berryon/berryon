import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { transformSync } from "esbuild";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  canConnectNodeFlow,
  createNodeFlowNode,
  createNodeFlowRun,
  editIdleNodeFlow,
  getNodeFlowNodeSize,
  isNodeFlowNodeLocked,
} from "../../lib/node-flow.ts";
import { computeNodeFlowLayout } from "../../lib/node-flow-auto-layout.ts";
import {
  copyNodeFlowSelection,
  moveNodeFlowNodes,
  removeNodeFlowSelectionPruned,
  resizeNodeFlowNodes,
} from "../../lib/node-flow-editor-actions.ts";
import {
  createNodeFlowGroup,
  moveNodeFlowGroupMembers,
  pruneNodeFlowGroups,
  removeNodeFlowGroup,
  updateNodeFlowGroup,
} from "../../lib/node-flow-groups.ts";
import { createNodeFlowHistory } from "../../lib/node-flow-history.ts";
import {
  applyNodeFlowImageDraftEdit,
  mergeNodeFlowImageDraftPatch,
  withNodeFlowImageNegativePrompt,
} from "../../lib/node-flow-image-edit.ts";
import { createNodeFlowImagePreferences } from "../../lib/node-flow-image-preferences.ts";
import {
  getNodeFlowImageDraftSettings,
  isNodeFlowImageGenerationValid,
} from "../../lib/node-flow-image-settings.ts";
import { NODE_FLOW_LAYOUT_DEFAULT_GAP } from "../../lib/node-flow-layout-types.ts";
import {
  findFreeNodeFlowPosition,
  placeBesideNodeFlowNode,
  settleNodeFlowLayout,
} from "../../lib/node-flow-placement.ts";
import { addNodeFlowPlaylistClips } from "../../lib/node-flow-playlist.ts";
import { prepareNodeFlowResultApplication } from "../../lib/node-flow-result-apply.ts";
import {
  captureNodeFlowResultPreview,
  getNodeFlowDisplayMedia,
} from "../../lib/node-flow-result-preview.ts";
import { selectNodeFlowResult } from "../../lib/node-flow-results.ts";
import { tidyNodeFlowDocument } from "../../lib/node-flow-tidy.ts";
import { syncNodeFlowVideoEdges } from "../../lib/node-flow-video-settings.ts";
import { SELF_HOST_IMAGE_MODEL, selfHostVideoDraft } from "../../lib/video-starters.ts";
import {
  createNodeFlowPasteSequence,
  getNodeFlowDuplicatePosition,
  parseNodeFlowClipboard,
  serializeNodeFlowClipboard,
  snapNodeFlowPoint,
} from "./node-flow-clipboard.ts";
import { createNodeFlowImageNodeInserter } from "./node-flow-image-insert.ts";
import { retainNodeFlowExits, syncNodeFlowNodeDimensions } from "./node-flow-node-presence.ts";
import { createNodeFlowResultActions } from "./node-flow-result-actions.ts";
import { createNodeFlowPreviewEdges, syncNodeFlowEdgeSelection } from "./node-flow-selection.ts";
import type { useNodeFlowEditor } from "./use-node-flow-editor";

const source = readFileSync(new URL("./use-node-flow-editor.ts", import.meta.url), "utf8");
const hookSource = transformSync(
  source.slice(source.indexOf("export function useNodeFlowEditor")).replace("export ", ""),
  { loader: "ts" },
).code;

function setup(count: number, initial?: NodeFlowDocument, selfHost = false) {
  let document =
    initial ??
    ({
      ...createNodeFlowDocument(),
      nodes: Array.from({ length: count }, (_, index) =>
        createNodeFlowNode("image", { x: 0, y: index * 10 }, { id: `node-${index}` }),
      ),
    } satisfies NodeFlowDocument);
  const errors: string[] = [];
  const listeners = new Map<string, (event: unknown) => void>();
  const slots: unknown[] = [];
  const layout: Array<() => void> = [];
  const effects: Array<() => void> = [];
  let cursor = 0;
  let changed = false;
  let clipboard = "";
  const clipboardAccess = { denied: false, reads: 0 };
  const notices: string[] = [];
  let editCount = 0;
  function useState<T>(initial: T | (() => T)) {
    const index = cursor++;
    if (!(index in slots)) {
      const state = {
        value: typeof initial === "function" ? (initial as () => T)() : initial,
        set(next: T | ((previous: T) => T)) {
          const value =
            typeof next === "function" ? (next as (previous: T) => T)(state.value) : next;
          if (value !== state.value) changed = true;
          state.value = value;
        },
      };
      slots[index] = state;
    }
    const state = slots[index] as { value: T; set: (next: T | ((previous: T) => T)) => void };
    return [state.value, state.set] as const;
  }
  function schedule(
    queue: Array<() => void>,
    effect: () => undefined | (() => void),
    dependencies: unknown[],
  ) {
    const index = cursor++;
    const previous = slots[index] as { dependencies: unknown[]; cleanup?: () => void } | undefined;
    if (previous && dependencies.every((value, i) => value === previous.dependencies[i])) return;
    queue.push(() => {
      previous?.cleanup?.();
      slots[index] = { dependencies, cleanup: effect() };
    });
  }
  const flow = {
    get document() {
      return document;
    },
    busy: false,
    conflict: false,
    edit(update: (value: NodeFlowDocument) => NodeFlowDocument) {
      editCount++;
      if (flow.busy || flow.conflict) return;
      try {
        document = editIdleNodeFlow(document, update);
      } catch (error) {
        errors.push((error as Error).message);
      }
    },
  };
  const useGraphState = <T extends { id: string; selected?: boolean }>(initial: T[]) => {
    const [items, setItems] = useState(initial);
    return [
      items,
      setItems,
      (changes: Array<{ id: string; selected?: boolean }>) =>
        setItems((previous) =>
          previous.map((item) => {
            const change = changes.find((value) => value.id === item.id);
            return change ? { ...item, selected: change.selected } : item;
          }),
        ),
    ];
  };
  const globals = {
    crypto,
    Map,
    Error,
    useState,
    useRef<T>(current: T) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current };
      return slots[index];
    },
    useCallback: <T>(callback: T) => callback,
    useMemo: <T>(callback: () => T) => callback(),
    useEffect: (effect: () => undefined | (() => void), dependencies: unknown[]) =>
      schedule(effects, effect, dependencies),
    useLayoutEffect: (effect: () => undefined | (() => void), dependencies: unknown[]) =>
      schedule(layout, effect, dependencies),
    useNodesState: useGraphState,
    useEdgesState: useGraphState,
    useReactFlow: () => ({
      screenToFlowPosition: (point: { x: number; y: number }) => point,
      getZoom: () => 1,
    }),
    useTranslation: () => ({ t: (key: string) => key }),
    window: {
      document: {
        querySelector: () => ({
          getBoundingClientRect: () => ({
            left: 100,
            top: 50,
            right: 900,
            bottom: 650,
            width: 800,
            height: 600,
          }),
        }),
      },
      matchMedia: () => ({ matches: true }),
      addEventListener: (name: string, callback: (event: unknown) => void) =>
        listeners.set(name, callback),
      removeEventListener: (name: string) => listeners.delete(name),
    },
    navigator: {
      clipboard: {
        writeText: async (text: string) => {
          clipboard = text;
        },
        readText: async () => {
          clipboardAccess.reads++;
          if (clipboardAccess.denied) throw new Error("NotAllowedError: Read permission denied.");
          return clipboard;
        },
      },
    },
    toast: {
      error: (message: string) => errors.push(message),
      info: (message: string) => notices.push(message),
    },
    env: { VITE_SELF_HOST_MODE: selfHost },
    SELF_HOST_IMAGE_MODEL,
    selfHostVideoDraft,
    createNodeFlowImagePreferences,
    isNodeFlowShortcutTarget: () => true,
    isComposingKey: () => false,
    canConnectNodeFlow,
    createNodeFlowNode,
    editIdleNodeFlow,
    addNodeFlowPlaylistClips,
    syncNodeFlowVideoEdges,
    moveNodeFlowNodes,
    resizeNodeFlowNodes,
    createNodeFlowGroup,
    moveNodeFlowGroupMembers,
    pruneNodeFlowGroups,
    removeNodeFlowGroup,
    updateNodeFlowGroup,
    applyNodeFlowImageDraftEdit,
    mergeNodeFlowImageDraftPatch,
    withNodeFlowImageNegativePrompt,
    getNodeFlowImageDraftSettings,
    isNodeFlowImageGenerationValid,
    computeNodeFlowLayout,
    createNodeFlowPreviewEdges,
    findFreeNodeFlowPosition,
    placeBesideNodeFlowNode,
    settleNodeFlowLayout,
    tidyNodeFlowDocument,
    snapNodeFlowPoint,
    getNodeFlowNodeSize,
    isNodeFlowNodeLocked,
    prepareNodeFlowResultApplication,
    selectNodeFlowResult,
    createNodeFlowResultActions,
    createNodeFlowImageNodeInserter,
    createNodeFlowHistory,
    retainNodeFlowExits,
    syncNodeFlowNodeDimensions,
    syncNodeFlowEdgeSelection,
    createNodeFlowPasteSequence,
    getNodeFlowDuplicatePosition,
    copyNodeFlowSelection,
    parseNodeFlowClipboard,
    serializeNodeFlowClipboard,
    removeNodeFlowSelectionPruned,
  };
  const hook = runInNewContext(
    `${hookSource}; useNodeFlowEditor`,
    globals,
  ) as typeof useNodeFlowEditor;
  const render = () => {
    let editor!: ReturnType<typeof useNodeFlowEditor>;
    for (let iteration = 0; iteration < 10; iteration++) {
      cursor = 0;
      changed = false;
      editor = hook(flow as Parameters<typeof useNodeFlowEditor>[0]);
      for (const effect of layout.splice(0)) effect();
      for (const effect of effects.splice(0)) effect();
      if (!changed) return editor;
    }
    throw new Error("Hook did not settle");
  };
  render();
  return {
    render,
    flow,
    errors,
    notices,
    clipboardAccess,
    setClipboard: (text: string) => {
      clipboard = text;
    },
    nativePaste: (text: string) => {
      let prevented = false;
      listeners.get("paste")?.({
        target: null,
        defaultPrevented: false,
        clipboardData: { getData: (type: string) => (type === "text/plain" ? text : "") },
        preventDefault() {
          prevented = true;
        },
      });
      return prevented;
    },
    editCount: () => editCount,
    key: (key: string) => listeners.get("keydown")?.({ key, metaKey: true, preventDefault() {} }),
    move: (x: number, y: number) =>
      listeners.get("mousemove")?.({ clientX: x, clientY: y, target: null }),
  };
}

test("swallowed capacity rejection cannot leave a pending selection that clears the next legal edit", () => {
  const harness = setup(200);
  harness.render().onNodesChange([{ type: "select", id: "node-0", selected: true }]);
  assert.deepEqual(Array.from(harness.render().selectedIds), ["node-0"]);
  assert.equal(harness.render().duplicate("node-0"), false);
  assert.equal(harness.flow.document.nodes.length, 200);
  assert.ok(harness.errors.includes("flowLimitReached"));
  harness.render().updateNode("node-0", { title: "Legal edit" });
  assert.equal(harness.flow.document.nodes[0].title, "Legal edit");
  assert.deepEqual(Array.from(harness.render().selectedIds), ["node-0"]);
});

test("successful paste then rejected paste preserves the second offset and current selection", async () => {
  const harness = setup(199);
  harness.move(300, 300);
  await harness.render().copy(["node-0"]);
  assert.equal(await harness.render().paste(), true);
  const first = harness.flow.document.nodes.at(-1)!;
  assert.deepEqual(first.position, { x: 300, y: 300 });
  assert.deepEqual(Array.from(harness.render().selectedIds), [first.id]);
  harness.move(305, 300);
  assert.equal(await harness.render().paste(), false);
  harness.render().updateNode(first.id, { title: "Still selected" });
  assert.deepEqual(Array.from(harness.render().selectedIds), [first.id]);
  harness.render().remove(["node-198"]);
  harness.render();
  assert.equal(await harness.render().paste(), true);
  const second = harness.flow.document.nodes.at(-1)!;
  assert.deepEqual(second.position, { x: 340, y: 340 });
  assert.deepEqual(Array.from(harness.render().selectedIds), [second.id]);
});

test("overlay pointers inside canvas bounds remain valid and truly outside pointers paste at the viewport center", async () => {
  const harness = setup(1);
  await harness.render().copy(["node-0"]);
  harness.move(200, 200);
  assert.equal(await harness.render().paste(), true);
  assert.deepEqual(harness.flow.document.nodes.at(-1)!.position, { x: 195, y: 195 });
  harness.move(1200, 800);
  assert.equal(await harness.render().paste(), true);
  assert.deepEqual(harness.flow.document.nodes.at(-1)!.position, { x: 495, y: 345 });
});

test("Cmd/Ctrl+V pastes nodes from the native paste event without reading the async clipboard", async () => {
  const harness = setup(1);
  await harness.render().copy(["node-0"]);
  const text = serializeNodeFlowClipboard(harness.flow.document, ["node-0"])!;
  harness.setClipboard("");
  harness.render();
  assert.equal(harness.nativePaste(text), true);
  assert.equal(harness.flow.document.nodes.length, 2);
  // Plain text is left to the browser and never consults the permission-gated clipboard API.
  assert.equal(harness.nativePaste("just words"), false);
  assert.equal(harness.flow.document.nodes.length, 2);
  assert.equal(harness.clipboardAccess.reads, 0);
});

test("context-menu paste explains a denied clipboard read only when nothing could be pasted", async () => {
  const harness = setup(1);
  harness.clipboardAccess.denied = true;
  assert.equal(await harness.render().paste(), false);
  assert.deepEqual(harness.notices, ["clipboardReadDenied"]);
  assert.equal(harness.flow.document.nodes.length, 1);
  assert.deepEqual(harness.errors, []);
});

test("a denied clipboard read pastes the in-memory copy without inviting a second paste", async () => {
  const harness = setup(1);
  await harness.render().copy(["node-0"]);
  harness.clipboardAccess.denied = true;
  assert.equal(await harness.render().paste(), true);
  assert.equal(harness.flow.document.nodes.length, 2);
  assert.equal(harness.clipboardAccess.reads, 1);
  assert.deepEqual(harness.notices, []);
  assert.deepEqual(harness.errors, []);
});

test("CmdD handles the current selection synchronously and resets each duplicate to the same pointer", () => {
  const harness = setup(1);
  harness.render().onNodesChange([{ type: "select", id: "node-0", selected: true }]);
  harness.render();
  harness.move(300, 300);
  harness.key("d");
  assert.equal(harness.flow.document.nodes.length, 2);
  assert.deepEqual(harness.flow.document.nodes.at(-1)!.position, { x: 300, y: 300 });
  harness.render();
  harness.key("d");
  assert.equal(harness.flow.document.nodes.length, 3);
  assert.deepEqual(harness.flow.document.nodes.at(-1)!.position, { x: 300, y: 300 });
  assert.deepEqual(Array.from(harness.render().selectedIds), [
    harness.flow.document.nodes.at(-1)!.id,
  ]);
});

test("context duplicate clears old selection and selects its new node only when the source was selected", () => {
  const harness = setup(2);
  harness.render().onNodesChange([{ type: "select", id: "node-0", selected: true }]);
  harness.render();
  assert.equal(harness.render().duplicate("node-1"), true);
  assert.deepEqual(Array.from(harness.render().selectedIds), []);
  harness.render().onNodesChange([{ type: "select", id: "node-1", selected: true }]);
  harness.render();
  assert.equal(harness.render().duplicate("node-1"), true);
  assert.deepEqual(Array.from(harness.render().selectedIds), [
    harness.flow.document.nodes.at(-1)!.id,
  ]);
});

function resultsFixture() {
  const document = createNodeFlowDocument();
  document.nodes = [
    createNodeFlowNode(
      "image",
      { x: 1020, y: 340 },
      { id: "source", count: 2, prompt: "Reference result fixture" },
    ),
  ];
  const projectId = crypto.randomUUID();
  const run = createNodeFlowRun(document, "source", projectId);
  const started = beginNodeFlowRun(document, run);
  const results = [0, 1].map((index) => ({
    mediaId: crypto.randomUUID(),
    url: `https://img.berryon.ai/result-${index}.png`,
    mediaType: "image" as const,
    width: 1768,
    height: 1000,
  }));
  return {
    runId: run.id,
    results,
    document: applyNodeFlowTask(started, run.id, {
      id: crypto.randomUUID(),
      projectId,
      status: "succeeded",
      errorMessage: null,
      results,
    }),
  };
}

test("applying a result preserves owner selection, runs and edges with two native undo steps", () => {
  const fixture = resultsFixture();
  const harness = setup(0, fixture.document);
  harness.render().onNodesChange([{ type: "select", id: "source", selected: true }]);
  const before = harness.flow.document;
  assert.equal(
    harness.render().applyResult("source", fixture.runId, fixture.results[1].mediaId),
    true,
  );
  const applied = harness.flow.document.nodes.at(-1)!;
  assert.equal(harness.flow.document.nodes.length, 2);
  assert.equal(harness.flow.document.runs, before.runs);
  assert.equal(harness.flow.document.edges, before.edges);
  assert.equal(harness.flow.document.nodes[0], before.nodes[0]);
  assert.deepEqual(applied.position, { x: 1582, y: 340 });
  assert.equal(applied.media?.id, fixture.results[1].mediaId);
  assert.equal(applied.resultHistory, undefined);
  assert.deepEqual(getNodeFlowNodeSize(applied), { width: 442, height: 250 });
  assert.deepEqual(Array.from(harness.render().selectedIds), ["source"]);
  harness.render().undo();
  assert.equal(harness.flow.document.nodes.at(-1)!.id, applied.id);
  assert.equal(harness.flow.document.nodes.at(-1)!.media, null);
  harness.render().undo();
  assert.equal(harness.flow.document.nodes.length, 1);
  assert.deepEqual(Array.from(harness.render().selectedIds), ["source"]);
  harness.render().redo();
  harness.render().redo();
  assert.equal(harness.flow.document.nodes.at(-1)!.media?.id, fixture.results[1].mediaId);
  assert.deepEqual(harness.errors, []);
});

test("result application rejects capacity before either history entry or selection changes", () => {
  const fixture = resultsFixture();
  for (let i = 1; i < 200; i++)
    fixture.document.nodes.push(createNodeFlowNode("text", { x: i * 10, y: 0 }));
  const harness = setup(0, fixture.document);
  harness.render().onNodesChange([{ type: "select", id: "source", selected: true }]);
  harness.render();
  const before = harness.flow.document;
  harness.render().applyResult("source", fixture.runId, fixture.results[1].mediaId);
  assert.equal(harness.flow.document, before);
  assert.equal(harness.render().canUndo, false);
  assert.deepEqual(Array.from(harness.render().selectedIds), ["source"]);
  assert.deepEqual(harness.errors, ["flowLimitReached"]);
});

test("an inconsistent saved reference rejects before creating an empty node", () => {
  const fixture = resultsFixture();
  fixture.document.runs[0].promptParts = [{ type: "reference", nodeId: "reference" }];
  const harness = setup(0, fixture.document);
  harness.render().onNodesChange([{ type: "select", id: "source", selected: true }]);
  const before = harness.flow.document;
  harness.render().applyResult("source", fixture.runId, fixture.results[1].mediaId);
  assert.equal(harness.flow.document, before);
  assert.equal(harness.render().canUndo, false);
  assert.deepEqual(Array.from(harness.render().selectedIds), ["source"]);
  assert.deepEqual(harness.errors, ["resultReferencesUnavailable"]);
});

test("applying saved chips retains assets and unbound image slots through both undo steps", () => {
  const fixture = resultsFixture();
  const run = fixture.document.runs[0];
  assert.equal(run.request.kind, "image");
  if (run.request.kind !== "image") throw new Error("wrong kind");
  const asset = {
    type: "asset" as const,
    assetId: crypto.randomUUID(),
    title: "Saved asset",
    media: { url: "https://img.berryon.ai/asset.png" },
  };
  run.promptParts = [
    { type: "text", text: "Use " },
    { type: "image-slot", number: 1 },
    { type: "text", text: " with " },
    asset,
  ];
  const frozen = JSON.stringify(fixture.document.runs);
  const harness = setup(0, fixture.document);
  harness.render().onNodesChange([{ type: "select", id: "source", selected: true }]);
  harness.render().applyResult("source", fixture.runId, fixture.results[1].mediaId);
  const applied = harness.flow.document.nodes.at(-1)!;
  assert.deepEqual(applied.draft.promptParts, [
    { type: "text", text: "Use " },
    { type: "image-slot", number: 1 },
    { type: "text", text: " with " },
    asset,
  ]);
  assert.equal(applied.draft.prompt, "Use {{Image 1}} with {{Image 1}}");
  assert.equal(applied.resultHistory, undefined);
  assert.deepEqual(harness.flow.document.edges, []);
  assert.equal(JSON.stringify(harness.flow.document.runs), frozen);
  assert.deepEqual(harness.errors, []);
  harness.render().undo();
  assert.equal(harness.flow.document.nodes.at(-1)!.media, null);
  harness.render().undo();
  assert.equal(harness.flow.document.nodes.length, 1);
  harness.render().redo();
  harness.render().redo();
  assert.deepEqual(harness.flow.document.nodes.at(-1)!.draft, applied.draft);
  assert.equal(JSON.stringify(harness.flow.document.runs), frozen);
});

test("selecting a result and selecting the already current result both accept without duplicate history", () => {
  const fixture = resultsFixture();
  const harness = setup(0, fixture.document);
  assert.equal(harness.render().selectResult("source", fixture.runId, "not-a-member"), false);
  assert.equal(
    harness.render().selectResult("source", fixture.runId, fixture.results[1].mediaId),
    true,
  );
  assert.equal(
    harness.render().selectResult("source", fixture.runId, fixture.results[1].mediaId),
    true,
  );
  harness.render().undo();
  assert.equal(harness.flow.document.nodes[0].media?.id, fixture.results[0].mediaId);
  assert.equal(harness.render().canUndo, false);
});

test("selecting history after its input was removed restores the draft in one undo step", () => {
  const fixture = resultsFixture();
  const run = fixture.document.runs[0];
  if (run.request.kind !== "image") throw new Error("Expected image run");
  run.promptParts = [
    { type: "text", text: "Use " },
    { type: "image-slot", number: 1 },
  ];
  const node = fixture.document.nodes[0];
  node.draft = {
    ...node.draft,
    count: 1,
    prompt: "Changed draft",
    promptParts: [{ type: "text", text: "Changed draft" }],
  };
  const harness = setup(0, fixture.document);
  harness.render().onNodesChange([{ type: "select", id: "source", selected: true }]);
  const before = harness.flow.document;
  assert.equal(
    harness.render().selectResult("source", fixture.runId, fixture.results[1].mediaId),
    true,
  );
  const selected = harness.flow.document;
  assert.equal(selected.nodes[0].media?.id, fixture.results[1].mediaId);
  assert.equal(selected.nodes[0].draft.prompt, "Use {{Image 1}}");
  assert.equal(selected.nodes[0].draft.count, 1);
  assert.deepEqual(selected.nodes[0].draft.promptParts, [
    { type: "text", text: "Use " },
    { type: "image-slot", number: 1 },
  ]);
  assert.deepEqual(selected.edges, before.edges);
  assert.deepEqual(selected.runs, before.runs);
  assert.deepEqual(Array.from(harness.render().selectedIds), ["source"]);
  assert.deepEqual(harness.errors, []);
  harness.render().undo();
  assert.deepEqual(harness.flow.document.nodes, before.nodes);
  assert.equal(harness.render().canUndo, false);
  harness.render().redo();
  assert.deepEqual(harness.flow.document.nodes, selected.nodes);
  assert.deepEqual(harness.flow.document.runs, before.runs);
  assert.deepEqual(harness.flow.document.edges, before.edges);
});

test("result previews persist through editor history without changing the committed result or paid run", () => {
  const fixture = resultsFixture();
  const harness = setup(0, fixture.document);
  const before = harness.flow.document;
  const snapshot = captureNodeFlowResultPreview(before.nodes[0]);
  assert.equal(
    harness.render().previewResult("source", fixture.runId, fixture.results[1].mediaId),
    true,
  );
  const preview = harness.flow.document;
  assert.equal(preview.nodes[0].media?.id, fixture.results[0].mediaId);
  assert.equal(getNodeFlowDisplayMedia(preview, preview.nodes[0])?.id, fixture.results[1].mediaId);
  assert.equal(preview.nodes[0].draft, before.nodes[0].draft);
  assert.equal(preview.runs, before.runs);
  assert.equal(preview.edges, before.edges);
  assert.equal(
    harness.render().previewResult("source", fixture.runId, fixture.results[1].mediaId),
    true,
  );
  assert.equal(harness.flow.document, preview);
  assert.equal(harness.render().previewResult("source", fixture.runId, "foreign-result"), false);
  harness.render().restoreResultPreview("source", snapshot);
  assert.deepEqual(harness.flow.document.nodes, before.nodes);
  harness.render().undo();
  assert.deepEqual(harness.flow.document.nodes, preview.nodes);
  harness.render().redo();
  assert.deepEqual(harness.flow.document.nodes, before.nodes);
  assert.equal(harness.flow.document.runs, before.runs);
  assert.deepEqual(harness.errors, []);
});

test("busy editors reject previews and replacing uploaded media clears an old preview", () => {
  const fixture = resultsFixture();
  const harness = setup(0, fixture.document);
  harness.flow.busy = true;
  assert.equal(
    harness.render().previewResult("source", fixture.runId, fixture.results[1].mediaId),
    false,
  );
  assert.equal(harness.flow.document, fixture.document);
  harness.flow.busy = false;
  harness.render().previewResult("source", fixture.runId, fixture.results[1].mediaId);
  const replacement = { id: "upload", url: "https://img.berryon.ai/replacement.png" };
  harness.render().updateNode("source", { media: replacement, size: undefined });
  assert.equal(harness.flow.document.nodes[0].resultPreview, undefined);
  assert.equal(harness.flow.document.nodes[0].origin, null);
  assert.deepEqual(harness.flow.document.nodes[0].media, replacement);
  assert.deepEqual(harness.errors, []);
});

test("automatic primary image loads persist without creating an undo step or changing paid runs", () => {
  const fixture = resultsFixture();
  const harness = setup(0, fixture.document);
  const before = harness.flow.document;
  const media = before.nodes[0].media!;
  const dimensions = { width: 640, height: 360 };
  assert.equal(harness.render().loadImage("source", media, dimensions), true);
  const loaded = harness.flow.document;
  assert.deepEqual(loaded.nodes[0].size, { width: 442, height: 250 });
  assert.deepEqual(loaded.nodes[0].imageDisplayMetadata, { url: media.url, ...dimensions });
  assert.equal(loaded.nodes[0].position, before.nodes[0].position);
  assert.equal(loaded.nodes[0].media, media);
  assert.equal(loaded.runs, before.runs);
  assert.equal(harness.render().loadImage("source", media, dimensions), false);
  assert.equal(harness.flow.document, loaded);
  harness.render().undo();
  assert.deepEqual(harness.flow.document.nodes, loaded.nodes);
  assert.equal(harness.render().canUndo, false);
  harness.render().redo();
  assert.deepEqual(harness.flow.document.nodes, loaded.nodes);
  assert.equal(harness.flow.document.runs, before.runs);
  assert.deepEqual(harness.errors, []);
});

test("library image and video insertions preserve the current selection and undo without altering runs", () => {
  const harness = setup(1);
  harness.render().onNodesChange([{ type: "select", id: "node-0", selected: true }]);
  const before = harness.flow.document;
  for (const type of ["image", "video"] as const) {
    const media = { id: crypto.randomUUID(), url: `https://img.berryon.ai/${type}.mp4` };
    const node = harness
      .render()
      .addNode(type, { x: 600, y: 300 }, [], media, "Library media", "output", "preserve");
    assert.ok(node);
    assert.equal(node.type, type);
    assert.deepEqual(node.media, media);
    assert.equal(node.origin, null);
    assert.deepEqual(Array.from(harness.render().selectedIds), ["node-0"]);
  }
  const inserted = harness.flow.document;
  assert.equal(inserted.runs, before.runs);
  harness.render().undo();
  harness.render().undo();
  assert.deepEqual(harness.flow.document.nodes, before.nodes);
  harness.render().redo();
  harness.render().redo();
  assert.deepEqual(harness.flow.document.nodes, inserted.nodes);
  assert.equal(harness.flow.document.runs, before.runs);
  assert.deepEqual(harness.errors, []);
});

test("ordinary insertion still selects the new node, and rejected library insertion reports no node", () => {
  const harness = setup(199);
  const node = harness.render().addNode("image", { x: 600, y: 300 });
  assert.ok(node);
  assert.deepEqual(Array.from(harness.render().selectedIds), [node.id]);
  const rejected = harness
    .render()
    .addNode("video", { x: 900, y: 300 }, [], undefined, "Library", "output", "preserve");
  assert.equal(rejected, undefined);
  assert.equal(harness.flow.document.nodes.length, 200);
  assert.deepEqual(Array.from(harness.render().selectedIds), [node.id]);
  assert.ok(harness.errors.includes("flowLimitReached"));
});

test("primary image loads reject stale media, active previews and editor locks without history", () => {
  const fixture = resultsFixture();
  const harness = setup(0, fixture.document);
  const media = fixture.document.nodes[0].media!;
  const dimensions = { width: 200, height: 113 };
  assert.equal(
    harness.render().loadImage("source", { ...media, id: "outdated" }, dimensions),
    false,
  );
  for (const lock of ["busy", "conflict"] as const) {
    harness.flow[lock] = true;
    assert.equal(harness.render().loadImage("source", media, dimensions), false);
    harness.flow[lock] = false;
  }
  assert.equal(harness.render().canUndo, false);
  harness.render().previewResult("source", fixture.runId, fixture.results[1].mediaId);
  const preview = harness.flow.document;
  assert.equal(harness.render().loadImage("source", media, dimensions), false);
  assert.equal(harness.flow.document, preview);
  harness.render().undo();
  assert.deepEqual(harness.flow.document.nodes, fixture.document.nodes);
  assert.equal(harness.render().canUndo, false);
  assert.deepEqual(harness.errors, []);
});

/** One locked (active run) node plus two unlocked nodes at distinct grid cells. */
function layoutFixture(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes = [
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "locked", prompt: "Running" }),
    createNodeFlowNode("image", { x: 100, y: 50 }, { id: "a" }),
    createNodeFlowNode("image", { x: 500, y: 30 }, { id: "b" }),
  ];
  return beginNodeFlowRun(document, createNodeFlowRun(document, "locked", crypto.randomUUID()));
}

function expectedGrid(document: NodeFlowDocument, ids: readonly string[]) {
  return new Map(
    computeNodeFlowLayout(
      ids.map((id) => {
        const node = document.nodes.find((item) => item.id === id)!;
        const { width, height } = getNodeFlowNodeSize(node);
        return { id, x: node.position.x, y: node.position.y, width, height };
      }),
      "grid",
      NODE_FLOW_LAYOUT_DEFAULT_GAP,
    ).map((result) => [result.id, { x: result.x, y: result.y }] as const),
  );
}

/** Plain-object copy: hook-created points live in the VM realm and cannot be deepStrictEqual'd. */
const at = (point: { x: number; y: number }) => ({ x: point.x, y: point.y });

test("layout only moves unlocked nodes and keeps the locked node fixed in one history step", () => {
  const fixture = layoutFixture();
  const harness = setup(0, fixture);
  assert.equal(isNodeFlowNodeLocked(harness.flow.document, "locked"), true);
  const before = harness.flow.document;
  const lockedPosition = { ...before.nodes[0].position };
  const expected = expectedGrid(before, ["a", "b"]);
  const editsBefore = harness.editCount();
  assert.equal(
    harness.render().layoutNodes(["locked", "a", "b"], "grid", NODE_FLOW_LAYOUT_DEFAULT_GAP),
    true,
  );
  const after = harness.flow.document;
  assert.equal(harness.editCount(), editsBefore + 1);
  assert.deepEqual(at(after.nodes[0].position), lockedPosition);
  assert.deepEqual(at(after.nodes[1].position), expected.get("a"));
  assert.deepEqual(at(after.nodes[2].position), expected.get("b"));
  assert.notDeepEqual(at(after.nodes[1].position), at(before.nodes[1].position));
  assert.notDeepEqual(at(after.nodes[2].position), at(before.nodes[2].position));
  assert.equal(after.runs, before.runs);
  assert.equal(after.edges, before.edges);
  // One undo restores both movable positions; the locked node never moved and has no history.
  assert.equal(harness.render().canUndo, true);
  harness.render().undo();
  assert.deepEqual(at(harness.flow.document.nodes[0].position), lockedPosition);
  assert.deepEqual(at(harness.flow.document.nodes[1].position), at(before.nodes[1].position));
  assert.deepEqual(at(harness.flow.document.nodes[2].position), at(before.nodes[2].position));
  assert.equal(harness.render().canUndo, false);
});

test("layout is a false no-op when fewer than two selected nodes are unlocked", () => {
  const harness = setup(0, layoutFixture());
  const before = harness.flow.document;
  const editsBefore = harness.editCount();
  for (const ids of [["locked", "a"], ["locked"], ["a"]])
    assert.equal(
      harness.render().layoutNodes(ids, "grid", NODE_FLOW_LAYOUT_DEFAULT_GAP),
      false,
      ids.join(","),
    );
  assert.equal(harness.flow.document, before);
  assert.equal(harness.editCount(), editsBefore);
  assert.equal(harness.render().canUndo, false);
  assert.deepEqual(
    before.nodes.map((node) => at(node.position)),
    harness.flow.document.nodes.map((node) => at(node.position)),
  );
  assert.deepEqual(harness.errors, []);
});

test("layout keeps the old behavior for an all-unlocked selection", () => {
  const harness = setup(3);
  const before = harness.flow.document;
  const ids = ["node-0", "node-1", "node-2"];
  const expected = expectedGrid(before, ids);
  const editsBefore = harness.editCount();
  assert.equal(harness.render().layoutNodes(ids, "grid", NODE_FLOW_LAYOUT_DEFAULT_GAP), true);
  const after = harness.flow.document;
  assert.equal(harness.editCount(), editsBefore + 1);
  for (const [index, id] of ids.entries())
    assert.deepEqual(at(after.nodes[index].position), expected.get(id));
  assert.deepEqual(after.edges, before.edges);
  assert.deepEqual(after.runs, before.runs);
  // Re-applying an unchanged layout succeeds without another edit or history entry.
  assert.equal(harness.render().layoutNodes(ids, "grid", NODE_FLOW_LAYOUT_DEFAULT_GAP), true);
  assert.equal(harness.flow.document, after);
  assert.equal(harness.editCount(), editsBefore + 1);
  harness.render().undo();
  assert.deepEqual(
    harness.flow.document.nodes.map((node) => at(node.position)),
    before.nodes.map((node) => at(node.position)),
  );
  assert.equal(harness.render().canUndo, false);
});

test("port-created playlist and upstream video nodes populate playlist.clips", () => {
  const initial = createNodeFlowDocument();
  initial.nodes = [
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      {
        id: "vid-1",
        title: "Clip 1",
        media: { id: "m1", url: "https://img.berryon.ai/clip1.mp4", duration: 6 },
      },
    ),
    createNodeFlowNode(
      "video",
      { x: 0, y: 300 },
      {
        id: "vid-2",
        title: "Clip 2",
        media: { id: "m2", url: "https://img.berryon.ai/clip2.mp4", duration: 4 },
      },
    ),
  ];
  const harness = setup(0, initial);
  const playlist = harness
    .render()
    .addNode("playlist", { x: 550, y: 0 }, ["vid-1", "vid-2"], undefined, "Playlist", "output");
  assert.ok(playlist);
  const savedPlaylist = harness.flow.document.nodes.find((node) => node.id === playlist.id);
  assert.deepEqual(savedPlaylist?.playlist?.clips, [
    { nodeId: "vid-1", trimStart: 0, trimEnd: 6 },
    { nodeId: "vid-2", trimStart: 0, trimEnd: 4 },
  ]);

  // Creating a video node with ready media from the playlist's input port also appends to clips
  const addedVideo = harness
    .render()
    .addNode(
      "video",
      { x: 0, y: 600 },
      [playlist.id],
      { id: "m3", url: "https://img.berryon.ai/clip3.mp4", duration: 8 },
      "Clip 3",
      "input",
    );
  assert.ok(addedVideo);
  const updatedPlaylist = harness.flow.document.nodes.find((node) => node.id === playlist.id);
  assert.deepEqual(updatedPlaylist?.playlist?.clips, [
    { nodeId: "vid-1", trimStart: 0, trimEnd: 6 },
    { nodeId: "vid-2", trimStart: 0, trimEnd: 4 },
    { nodeId: addedVideo.id, trimStart: 0, trimEnd: 8 },
  ]);
});

test("the canvas yields a prior selection to an open menu and resumes on dismissal", () => {
  const harness = setup(3);
  harness.render().onNodesChange([
    { type: "select", id: "node-0", selected: true },
    { type: "select", id: "node-1", selected: true },
  ]);
  harness
    .render()
    .setMenu({ kind: "node", nodeId: "node-2", point: { x: 0, y: 0 }, sourceIds: [] });
  harness.render();
  harness.key("Backspace");
  assert.equal(harness.flow.document.nodes.length, 3);
  harness.render().setMenu(null);
  harness.render();
  harness.key("Backspace");
  assert.deepEqual(
    harness.flow.document.nodes.map((node) => node.id),
    ["node-2"],
  );
});

test("duplicate clones every target node when given a multi-node selection", () => {
  const harness = setup(3);
  harness.render().onNodesChange([
    { type: "select", id: "node-0", selected: true },
    { type: "select", id: "node-1", selected: true },
  ]);
  assert.equal(harness.render().duplicate(["node-0", "node-1"]), true);
  assert.equal(harness.flow.document.nodes.length, 5);
  assert.deepEqual(harness.render().selectedIds.length, 2);
});

test("self-host add uses shared models and keeps existing nodes untouched", () => {
  const harness = setup(1, undefined, true);
  const image = harness.render().addNode("image", { x: 100, y: 0 });
  assert.equal(image?.draft.image?.model, "nano-banana-2");
  const video = harness.render().addNode("video", { x: 500, y: 0 });
  assert.equal(video?.draft.video?.model, "kling-v3-pro");
  assert.equal(video?.draft.video?.mode, "text");
  const linked = harness
    .render()
    .addNode("video", { x: 500, y: 300 }, ["node-0"], undefined, "Shot", "output");
  assert.equal(linked?.draft.video?.mode, "first-frame");
  assert.equal(harness.flow.document.nodes[0].draft.image, undefined);
});
