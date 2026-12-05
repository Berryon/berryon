import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { collectDecomposeRecovery, readDecomposeRecovery } from "./decompose-recovery";

const dom = installDomTestGlobals();
const { createElement } = await import("react");
const { act, cleanup, render, waitFor } = await import("@testing-library/react");
const {
  Editor: TldrawEditor,
  createShapeId,
  createTLStore,
  defaultBindingUtils,
  defaultShapeUtils,
  defaultTools,
  getSnapshot,
  loadSnapshot,
  PageRecordType,
} = await import("tldraw");
const { useAgentDecompositionRecovery } = await import(
  "@/components/canvas/use-agent-decomposition-recovery"
);
const { finalizeDecomposeTask } = await import("@/stores/generation-task-finalize");
const { useAgentStore } = await import("@/stores/use-agent-store");
const { useGenerationTaskStore } = await import("@/stores/use-generation-task-store");
const { executeGenerationTaskSubmitted } = await import("./agent/action-executor/image-actions");
const { notifyCanvasSaved, onCanvasSaveRequest } = await import("./canvas-events");
const {
  createDecomposePlaceholder,
  getDecomposeResultRootId,
  hasAppliedDecomposeTask,
  prepareAgentDecomposition,
} = await import("./decompose-canvas-task");

const projectId = "5743f780-7f20-4b62-899c-a97184acf8ba";
const runId = "cdaa102b-1b3b-4fb5-9962-65fe02bee009";
const sourceShapeId = createShapeId("original");
const originalTaskId = "04e2a0e3-d567-4862-9755-83f2258abe10";
const originalFetch = globalThis.fetch;
const initialTasks = useGenerationTaskStore.getState();
const editors: Editor[] = [];

afterEach(() => {
  cleanup();
  for (const editor of editors.splice(0)) editor.dispose();
  document.body.replaceChildren();
  useGenerationTaskStore.setState(initialTasks);
  useAgentStore.getState().setEditor(null);
  globalThis.fetch = originalFetch;
});
after(() => dom.restore());

function createEditor(snapshot?: ReturnType<typeof getSnapshot>) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const editor = new TldrawEditor({
    store: createTLStore({ shapeUtils: defaultShapeUtils, bindingUtils: defaultBindingUtils }),
    shapeUtils: defaultShapeUtils,
    bindingUtils: defaultBindingUtils,
    tools: defaultTools,
    getContainer: () => container,
  });
  editors.push(editor);
  if (snapshot) loadSnapshot(editor.store, snapshot);
  return editor;
}

function connect(editor: Editor) {
  useGenerationTaskStore.getState().setProjectId(projectId);
  useAgentStore.getState().setEditor(editor);
}

function summary(
  taskId: string,
  status: GenerationTaskSummary["status"],
  options: { sourceShapeId?: string; retryOfTaskId?: string; manual?: boolean } = {},
): GenerationTaskSummary {
  const timestamp = new Date().toISOString();
  return {
    id: taskId,
    projectId,
    userId: "dev-agent",
    type: "image_generate",
    source: options.manual ? "ui" : "agent",
    status,
    priority: 0,
    retryOfTaskId: options.retryOfTaskId,
    requestPayload: {
      operation: "decompose",
      payload: { imageUrl: "https://example.test/source.png" },
      metadata: options.manual
        ? undefined
        : {
            agent: {
              runId,
              toolCallId: "tool-decompose",
              toolName: "decompose_image",
              sourceShapeId: options.sourceShapeId,
            },
          },
    },
    provider: "fixture",
    providerModel: "fixture",
    providerTaskId: null,
    providerRequestId: null,
    creditsReserved: 0,
    creditsReservationStatus: status === "succeeded" ? "consumed" : "reserved",
    errorCode: null,
    errorMessage: null,
    attemptCount: 1,
    queuePosition: null,
    etaSeconds: null,
    results:
      status === "succeeded"
        ? [0, 1].map((layerIndex) => ({
            mediaId: crypto.randomUUID(),
            mediaType: "image",
            url: `https://example.test/layer-${layerIndex}.png`,
            layerMetadata: {
              layerType: layerIndex === 0 ? "background" : "subject",
              layerIndex,
              bbox: { x: 0, y: 0, w: 1, h: 1 },
              canvasSize: { width: 1024, height: 512 },
            },
          }))
        : null,
    startedAt: null,
    finishedAt: null,
    heartbeatAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

test("a persisted toolbar placeholder recovers all layers when its original was deleted", () => {
  const editor = createEditor();
  editor.createShape({ id: sourceShapeId, type: "image", props: { w: 400, h: 300 } });
  const placeholderId = createDecomposePlaceholder(editor, {
    taskId: originalTaskId,
    sourceShapeId,
    width: 400,
    height: 300,
    modelName: "Split",
  });
  editor.deleteShape(sourceShapeId);
  const reloaded = createEditor(getSnapshot(editor.store));
  const contexts = new Map(
    collectDecomposeRecovery(reloaded.getCurrentPageShapes()).map((entry) => [entry.taskId, entry]),
  );
  const store = {
    decomposeContext: contexts,
    clearDecomposeContext: (taskId: string) => contexts.delete(taskId),
  };
  const task = summary(originalTaskId, "succeeded", { manual: true });
  finalizeDecomposeTask(task, store, reloaded);
  finalizeDecomposeTask(task, store, reloaded);
  const shapes = reloaded.getCurrentPageShapes();
  assert.equal(
    shapes.find((shape) => shape.type === "group")?.meta.decompositionSourceId,
    sourceShapeId,
  );
  assert.equal(shapes.filter((shape) => shape.meta.source === "decomposed-layer").length, 2);
  assert.equal(reloaded.getShape(placeholderId), undefined);
  assert.equal(readDecomposeRecovery({ decompose: { taskId: null, sourceShapeId } }), null);
});

test("a silent group refusal keeps the placeholder and creates no applied receipt", (t) => {
  const editor = createEditor();
  const original = summary(originalTaskId, "succeeded", { sourceShapeId });
  const ctx = prepareAgentDecomposition(editor, original.id, sourceShapeId, true);
  const contexts = new Map([[original.id, ctx]]);
  const store = {
    decomposeContext: contexts,
    clearDecomposeContext: (id: string) => contexts.delete(id),
  };
  const assetsBefore = editor.getAssets().map((asset) => asset.id);
  const create = editor.createShape.bind(editor);
  const refusal = t.mock.method(editor, "createShape", (shape: Parameters<typeof create>[0]) =>
    shape.type === "group" ? editor : create(shape),
  );
  assert.throws(() => finalizeDecomposeTask(original, store, editor), /group was not created/);
  assert.equal(hasAppliedDecomposeTask(editor, original.id), false);
  assert.equal(contexts.has(original.id), true);
  assert.equal(editor.getCurrentPageShapes().length, 1);
  assert.deepEqual(
    editor.getAssets().map((asset) => asset.id),
    assetsBefore,
  );

  refusal.mock.restore();
  finalizeDecomposeTask(original, store, editor);
  assert.ok(hasAppliedDecomposeTask(editor, original.id));
  assert.equal(editor.getShape(getDecomposeResultRootId(original.id))?.type, "group");
});

test("late recovery uses the surviving source page without switching the editor view", () => {
  const editor = createEditor();
  const sourcePageId = editor.getCurrentPageId();
  editor.createShape({ id: sourceShapeId, type: "image", props: { w: 400, h: 300 } });
  const original = summary(originalTaskId, "succeeded", { sourceShapeId });
  const viewPageId = PageRecordType.createId("view");
  editor.createPage({ id: viewPageId, name: "Other page" });
  editor.setCurrentPage(viewPageId);
  const ctx = prepareAgentDecomposition(editor, original.id, sourceShapeId, false);
  const contexts = new Map([[original.id, ctx]]);
  finalizeDecomposeTask(
    original,
    { decomposeContext: contexts, clearDecomposeContext: (id) => contexts.delete(id) },
    editor,
  );

  const rootId = getDecomposeResultRootId(original.id);
  assert.equal(editor.getShape(rootId)?.parentId, sourcePageId);
  assert.equal(editor.getCurrentPageId(), viewPageId);
  assert.deepEqual(editor.getCurrentPageShapes(), []);
  assert.equal(editor.getShape(sourceShapeId)?.parentId, sourcePageId);
});

test("repeated Agent SSE creates one bound placeholder and preserves the source snapshot", () => {
  const editor = createEditor();
  connect(editor);
  editor.createShape({ id: sourceShapeId, type: "image", props: { w: 400, h: 300 } });
  const source = structuredClone(editor.getShape(sourceShapeId));
  const refreshes: string[][] = [];
  useGenerationTaskStore.setState({
    refreshTasks: async (ids) => {
      refreshes.push(ids);
      return [];
    },
  });
  const action = {
    _type: "generation_task_submitted",
    operation: "decompose",
    taskId: originalTaskId,
    projectId,
    mediaType: "image",
    prompt: "",
    aspectRatio: "4:3",
    sourceShapeId,
  } as const;
  assert.equal(executeGenerationTaskSubmitted(action, editor), true);
  const first = collectDecomposeRecovery(editor.getCurrentPageShapes());
  assert.equal(executeGenerationTaskSubmitted(action, editor), true);
  assert.deepEqual(collectDecomposeRecovery(editor.getCurrentPageShapes()), first);
  assert.equal(first.length, 1);
  assert.equal(first[0].sourceShapeId, sourceShapeId);
  assert.deepEqual(refreshes, [[originalTaskId]]);
  assert.deepEqual(editor.getShape(sourceShapeId), source);
  const persisted = {
    ...summary(originalTaskId, "running", { sourceShapeId }),
    updatedAt: "2025-01-01T00:00:00.000Z",
  };
  useGenerationTaskStore.getState().upsertTasks([persisted]);
  assert.equal(useGenerationTaskStore.getState().tasks.get(originalTaskId)?.status, "running");
  assert.equal(
    executeGenerationTaskSubmitted({ ...action, projectId: "another-project" }, editor),
    false,
  );
});

test("missed SSE discovers terminal tasks across pages and confirms only after the canvas save", async () => {
  const editor = createEditor();
  connect(editor);
  const activeId = crypto.randomUUID();
  const original = summary(originalTaskId, "succeeded");
  const retry = summary(crypto.randomUUID(), "succeeded", { retryOfTaskId: originalTaskId });
  const cursors: (string | null)[] = [];
  useGenerationTaskStore.setState({
    browseProjectTasks: async (_id, cursor = null, options) => {
      assert.equal(options?.unappliedAgentDecompositions, true);
      cursors.push(cursor);
      const tasks = cursor ? [original, retry] : [summary(activeId, "queued")];
      useGenerationTaskStore.getState().upsertTasks(tasks);
      return { tasks, nextCursor: cursor ? null : "older" };
    },
  });
  const acks: unknown[] = [];
  globalThis.fetch = async (_input, init) => {
    acks.push(JSON.parse(String(init?.body)));
    return new Response(null, { status: 204 });
  };
  let requestId: string | undefined;
  const unsubscribe = onCanvasSaveRequest((id) => {
    if (id) requestId = id;
  });
  try {
    function Recovery() {
      useAgentDecompositionRecovery(editor, projectId);
      return null;
    }
    render(createElement(Recovery));
    await waitFor(() => assert.equal(typeof requestId, "string"));
    assert.deepEqual(cursors, [null, "older"]);
    assert.deepEqual(acks, []);
    assert.ok(hasAppliedDecomposeTask(editor, original.id));
    assert.ok(hasAppliedDecomposeTask(editor, retry.id));
    assert.ok(
      collectDecomposeRecovery(editor.getCurrentPageShapes()).some(
        (entry) => entry.taskId === activeId && !entry.sourceShapeId,
      ),
    );

    const rootId = getDecomposeResultRootId(original.id);
    assert.equal(editor.getShape(rootId)?.type, "group");
    await act(async () => {
      notifyCanvasSaved(requestId);
    });
    await waitFor(() => assert.equal(acks.length, 1));
    assert.deepEqual(acks[0], {
      runId,
      projectId,
      toolCallId: "tool-decompose",
      success: true,
      canvasChange: { action: "create", taskId: original.id, shapeIds: [rootId] },
    });

    editor.deleteShape(rootId);
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    assert.deepEqual(cursors, [null, "older", null, "older"]);
    assert.equal(editor.getShape(rootId), undefined);
    const snapshot = JSON.parse(JSON.stringify(getSnapshot(editor.store)));
    const reloaded = createEditor(snapshot);
    assert.equal(reloaded.getShape(rootId), undefined);
    assert.ok(hasAppliedDecomposeTask(reloaded, original.id));
    assert.equal(editor.getShape(rootId), undefined);
    assert.equal(acks.length, 1);
  } finally {
    unsubscribe();
  }
});

test("a delayed canvas save cannot acknowledge the previous project's result", async () => {
  const editor = createEditor();
  connect(editor);
  const task = summary(originalTaskId, "succeeded");
  useGenerationTaskStore.setState({
    browseProjectTasks: async () => ({ tasks: [], nextCursor: null }),
  });
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(null, { status: 204 });
  };
  let requestId: string | undefined;
  const unsubscribe = onCanvasSaveRequest((id) => {
    if (id) requestId = id;
  });
  try {
    function Recovery() {
      useAgentDecompositionRecovery(editor, projectId);
      return null;
    }
    render(createElement(Recovery));
    useGenerationTaskStore.getState().upsertTasks([task]);
    await waitFor(() => assert.equal(typeof requestId, "string"));
    const nextEditor = createEditor();
    useGenerationTaskStore.getState().setProjectId(crypto.randomUUID());
    useAgentStore.getState().setEditor(nextEditor);
    await act(async () => {
      notifyCanvasSaved(requestId);
    });
    assert.equal(calls, 0);
    assert.deepEqual(nextEditor.getCurrentPageShapes(), []);
  } finally {
    unsubscribe();
  }
});
