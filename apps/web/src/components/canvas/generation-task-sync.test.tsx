import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { statusGenerationTasksSchema } from "@repo/shared";
import { act, cleanup, render } from "@testing-library/react";
import { type Editor, EditorContext } from "tldraw";
import { preloadI18nNamespaces } from "@/i18n";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { useAgentStore } from "@/stores/use-agent-store";
import { useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { GenerationTaskSync } from "./generation-task-sync";

const dom = installDomTestGlobals();
const nativeFetch = globalThis.fetch;
const projectId = "20000000-0000-4000-8000-000000000001";
const id = (i: number) => `10000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const pending = (i: number) => ({
  id: `shape:${i}`,
  type: "image",
  meta: { source: "generating", taskId: id(i) },
});

const task = (taskId: string) => ({
  id: taskId,
  projectId,
  status: "awaiting_submission",
  type: "image_generate",
  requestPayload: { prompt: taskId },
  updatedAt: "2026-09-15T00:00:00Z",
});

before(() => preloadI18nNamespaces(["canvas"]));
afterEach(() => {
  cleanup();
  globalThis.fetch = nativeFetch;
  useAgentStore.setState(useAgentStore.getInitialState(), true);
  useGenerationTaskStore.setState(useGenerationTaskStore.getInitialState(), true);
});
after(() => dom.restore());

async function mount(shapes: unknown[], beforeResponse?: (call: number) => Promise<void>) {
  const calls: string[][] = [];
  let changed!: () => void;
  const editor = {
    getCurrentPageShapes: () => shapes,
    store: {
      listen: (listener: () => void) => {
        changed = listener;
        return () => {};
      },
    },
  } as unknown as Editor;
  useGenerationTaskStore.getState().setProjectId(projectId);
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("/browse")) {
      return Response.json({ success: true, data: { tasks: [], nextCursor: null } });
    }
    assert.match(String(url), /generation-tasks\/status$/);
    const { taskIds, includePayload } = JSON.parse(String(init?.body));
    calls.push(taskIds);
    statusGenerationTasksSchema.parse({ taskIds, includePayload });
    assert.equal(includePayload, true);
    await beforeResponse?.(calls.length);
    return Response.json({ success: true, data: { tasks: taskIds.map(task) } });
  };
  await act(async () => {
    render(
      <EditorContext.Provider value={editor}>
        <GenerationTaskSync projectId={projectId} />
      </EditorContext.Provider>,
    );
  });
  return { calls, changed: () => changed() };
}

for (const count of [25, 100, 201]) {
  test(`recovers ${count} missing canvas tasks in status batches with full payloads`, async (t) => {
    const shapes = Array.from({ length: count * 20 }, (_, i) =>
      i < count ? pending(i) : { id: `shape:${i}`, type: "image", meta: {} },
    );
    const { calls } = await mount(shapes);
    const tasks = useGenerationTaskStore.getState().tasks;
    const ids = Array.from({ length: count }, (_, i) => id(i));
    assert.deepEqual(
      [...tasks.values()],
      ids.map((key) => ({ ...task(key), shapeIds: [] })),
    );
    assert.deepEqual(calls.flat(), ids);
    t.diagnostic(`${shapes.length} shapes, ${tasks.size} recovered, ${calls.length} status calls`);
    assert.equal(calls.length, Math.ceil(count / 100));
  });
}

function setChat(taskIds: string[]) {
  useAgentStore.setState({
    chatHistory: [
      {
        id: "message",
        role: "assistant",
        mode: "agent",
        timestamp: 1,
        segments: taskIds.map((taskId) => ({
          type: "generation_task" as const,
          taskId,
          status: "queued" as const,
          mediaType: "image" as const,
        })),
      },
    ],
  });
}

test("combines overlapping chat, bindings and decomposition without losing context", async () => {
  const ids = Array.from({ length: 105 }, (_, i) => id(i));
  setChat([...ids, id(1), "invalid"]);
  const context = { taskId: id(1), sourceShapeId: "shape:source" };
  const shapes = [
    pending(0),
    { ...pending(0), id: "shape:duplicate" },
    { id: "shape:layer", type: "image", meta: { decompose: context } },
    { id: "shape:invalid", type: "image", meta: { decompose: { taskId: "invalid" } } },
  ];
  const { calls, changed } = await mount(shapes);
  assert.deepEqual(calls, [ids.slice(0, 100), ids.slice(100)]);
  assert.equal(useGenerationTaskStore.getState().tasks.size, ids.length);
  assert.deepEqual(useGenerationTaskStore.getState().decomposeContext.get(id(1)), {
    ...context,
    placeholderShapeId: "shape:layer",
  });
  await act(async () => {
    shapes[2].id = "shape:replacement";
    shapes.push(pending(1));
    changed();
  });
  assert.equal(calls.length, 2);
  assert.equal(
    useGenerationTaskStore.getState().decomposeContext.get(id(1))?.placeholderShapeId,
    "shape:replacement",
  );
});

test("slow recovery reserves all IDs and reconnect retries only the disconnected batch", async (t) => {
  let disconnect!: () => void;
  const slow = new Promise<void>((_, reject) => {
    disconnect = () => reject(new TypeError("offline"));
  });
  const errors = t.mock.method(console, "error", () => {});
  const ids = Array.from({ length: 102 }, (_, i) => id(i));
  setChat([id(99), id(100)]);
  const { calls, changed } = await mount(
    Array.from({ length: 99 }, (_, i) => pending(i)),
    async (call) => {
      if (call === 1) await slow;
    },
  );
  await act(async () => {
    changed();
    setChat([id(99), id(100), id(101)]);
  });
  assert.deepEqual(calls, [ids.slice(0, 100), [id(100)], [id(101)]]);
  assert.equal(useGenerationTaskStore.getState().tasks.size, 2);
  await act(async () => disconnect());
  assert.equal(errors.mock.callCount(), 1);
  await act(async () => {
    window.dispatchEvent(new Event("online"));
    changed();
  });
  assert.equal(calls.length, 4);
  assert.deepEqual(calls[3], ids.slice(0, 100));
  const tasks = useGenerationTaskStore.getState().tasks;
  for (const key of ids) assert.deepEqual(tasks.get(key), { ...task(key), shapeIds: [] });
});
