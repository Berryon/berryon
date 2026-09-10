import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { collectDecomposeRecovery, readDecomposeRecovery } from "./decompose-recovery";

test("persisted split context restores all layers exactly once after losing the task store", () => {
  const placeholder = {
    id: "shape:pending",
    type: "image",
    x: 10,
    y: 20,
    props: { w: 100, h: 100 },
    meta: {
      source: "decomposing",
      decompose: { taskId: "task:split", sourceShapeId: "shape:source" },
    },
  };
  const shapes = new Map([[placeholder.id, JSON.parse(JSON.stringify(placeholder))]]);
  const contexts = new Map(
    collectDecomposeRecovery([...shapes.values()]).map((c) => [c.taskId, c]),
  );
  const created: unknown[] = [];
  let saves = 0;
  const grouped: string[][] = [];
  const editor = {
    getShape: (id: string) => shapes.get(id),
    select: () => {},
    markHistoryStoppingPoint: () => {},
    getCurrentPageId: () => "page:p",
    getShapePageTransform: (shape: { x: number; y: number }) => ({
      point: () => ({ x: shape.x, y: shape.y }),
    }),
    getCurrentToolId: () => "text",
    getEditingShapeId: () => "shape:editing",
    run: (fn: () => void) => fn(),
    createShape: () => {},
    reparentShapes: (ids: string[]) => grouped.push(ids),
  };
  const module = {
    exports: {} as { finalizeDecomposeTask: (task: unknown, store: unknown) => void },
  };
  const code = transformSync(
    readFileSync(new URL("../stores/generation-task-finalize.ts", import.meta.url), "utf8"),
    { loader: "tsx", format: "cjs", target: "es2022" },
  ).code;
  runInNewContext(code, {
    module,
    require: (name: string) => {
      if (name.includes("generation-binding"))
        return { sanitizeSerializableMeta: (meta: unknown) => meta };
      if (name.endsWith("/i18n")) return { i18n: { t: (key: string) => key } };
      if (name === "tldraw") return { createShapeId: () => "shape:group" };
      if (name.includes("use-agent-store"))
        return { useAgentStore: { getState: () => ({ editorRef: editor }) } };
      if (name.includes("canvas-events"))
        return {
          requestCanvasSave: () => {
            saves++;
          },
        };
      if (name.includes("decompose-client"))
        return {
          sortLayersForCreation: (layers: unknown[]) => layers,
          createDecomposedLayerShape: (_editor: unknown, layer: unknown) => {
            created.push(layer);
            return `shape:layer${created.length}`;
          },
          pickTopSubjectLayer: () => null,
        };
      if (name.includes("image-assets"))
        return { removePlaceholderShape: (_editor: unknown, id: string) => shapes.delete(id) };
      return {};
    },
  });
  const task = {
    id: "task:split",
    results: [0, 1].map((index) => ({
      url: `layer-${index}.png`,
      layerMetadata: { layerType: "subject", layerIndex: index, bbox: [0, 0, 100, 100] },
    })),
  };
  const store = {
    decomposeContext: contexts,
    clearDecomposeContext: (id: string) => contexts.delete(id),
  };
  module.exports.finalizeDecomposeTask(task, store);
  module.exports.finalizeDecomposeTask(task, store);
  assert.equal(created.length, 2);
  assert.equal(saves, 1);
  assert.deepEqual(
    grouped.map((ids) => Array.from(ids)),
    [["shape:layer1", "shape:layer2"]],
  );
  assert.equal(shapes.has(placeholder.id), false);
  assert.deepEqual(collectDecomposeRecovery([...shapes.values()]), []);
  assert.equal(
    readDecomposeRecovery({ decompose: { taskId: 123, sourceShapeId: "shape:source" } }),
    null,
  );
});
