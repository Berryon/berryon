import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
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
  const editor = { getShape: (id: string) => shapes.get(id), select: () => {} };
  const module = {
    exports: {} as { finalizeDecomposeTask: (task: unknown, store: unknown) => void },
  };
  const code = ts.transpileModule(
    readFileSync(new URL("../stores/generation-task-finalize.ts", import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;
  runInNewContext(code, {
    exports: module.exports,
    require: (name: string) => {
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
  assert.equal(shapes.has(placeholder.id), false);
  assert.deepEqual(collectDecomposeRecovery([...shapes.values()]), []);
  assert.equal(
    readDecomposeRecovery({ decompose: { taskId: 123, sourceShapeId: "shape:source" } }),
    null,
  );
});
