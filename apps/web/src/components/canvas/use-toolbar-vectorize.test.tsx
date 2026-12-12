import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

const source = readFileSync(new URL("./use-toolbar-vectorize.tsx", import.meta.url), "utf8");
const hookSource = transformSync(
  source.slice(source.indexOf("export function useToolbarVectorize")).replace("export ", ""),
  { loader: "ts" },
).code;

function setup(
  overrides: { sourceMeta?: string; firstPurchase?: boolean; submitError?: Error } = {},
) {
  const events: string[] = [];
  const updates: unknown[] = [];
  const taskStore = {
    submitVectorizeTask: async (input: unknown) => {
      events.push(`submit:${JSON.stringify(input)}`);
      if (overrides.submitError) throw overrides.submitError;
      return { id: "task-vec-1" };
    },
    bindTask: (_task: unknown, shapeId: string) => events.push(`bind:${shapeId}`),
  };
  const editor = {
    getShape: (id: string) => ({ id, type: "image", meta: { source: "generating" } }),
    updateShape: (partial: unknown) => {
      events.push("update-shape");
      updates.push(partial);
    },
    selectNone: () => events.push("select-none"),
  };
  const globals = {
    Error,
    crypto: globalThis.crypto,
    useState: (initial: unknown) => [
      initial,
      (next: unknown) => events.push(`set:${String(next)}`),
    ],
    useSession: () => ({ data: { user: { id: "user-1" } } }),
    useAIStore: Object.assign(
      (select: (s: { projectId: string }) => unknown) => select({ projectId: "proj-1" }),
      { getState: () => ({ projectId: "proj-1" }) },
    ),
    useGenerationTaskStore: (select: (s: typeof taskStore) => unknown) => select(taskStore),
    promptFirstPurchase: async () => overrides.firstPurchase ?? false,
    placePlaceholderNextToShape: () => ({ x: 520, y: 100 }),
    createPlaceholderShape: (_ed: unknown, opts: { modelId: string }) => {
      events.push(`placeholder:${opts.modelId}`);
      return "shape:placeholder";
    },
    removePlaceholderShape: (_ed: unknown, id: string) => events.push(`remove:${id}`),
    writeGenerationBinding: (meta: Record<string, unknown>, binding: unknown) => ({
      ...meta,
      generation: binding,
    }),
    requestCanvasSave: () => events.push("save"),
    toast: { error: (msg: string) => events.push(`toast-error:${msg}`) },
  };
  const hook = runInNewContext(
    `${hookSource}; useToolbarVectorize`,
    globals,
  )({
    editor,
    t: (key: string) => key,
    getSelectedShape: () => ({ id: "shape:src", type: "image", props: { w: 400, h: 200 } }),
    getSelectedAssetUrl: () => "https://img.berryon.ai/projects/proj-1/images/src.png",
    getSelectedImageMeta: () => ({ source: overrides.sourceMeta ?? "uploaded" }),
    selectedImageId: "shape:src",
  });
  return { hook, events, updates };
}

test("useToolbarVectorize creates a placeholder, submits vectorize task, and binds pending shape", async () => {
  const { hook, events, updates } = setup();
  await hook.handleVectorize();

  assert.ok(events.includes("placeholder:fal-ai/recraft/vectorize"));
  assert.ok(
    events.includes(
      'submit:{"projectId":"proj-1","imageData":"https://img.berryon.ai/projects/proj-1/images/src.png"}',
    ),
  );
  assert.ok(events.includes("bind:shape:placeholder"));
  assert.ok(events.includes("select-none"));
  assert.equal(
    (updates[0] as { meta: { generation: { status: string } } }).meta.generation.status,
    "pending",
  );
});

test("useToolbarVectorize cleans up placeholder and reports errors on submission failure", async () => {
  const { hook, events } = setup({ submitError: new Error("Vectorize backend error") });
  await hook.handleVectorize();

  assert.ok(events.includes("remove:shape:placeholder"));
  assert.ok(events.includes("toast-error:Vectorize backend error"));
});

test("useToolbarVectorize blocks while source image is generating", async () => {
  const { hook, events } = setup({ sourceMeta: "generating" });
  await hook.handleVectorize();

  assert.deepEqual(events, ["toast-error:floatingToolbar.vectorizeUnavailableGenerating"]);
});
