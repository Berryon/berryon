import assert from "node:assert/strict";
import test from "node:test";
import {
  applyLayerizeDraft,
  clearLayerizeDraft,
  layerizeDraftKey,
  readLayerizeDraft,
  updateLayerizeDraft,
  writeLayerizeDraft,
} from "./layerize-draft";

test("stores versioned layer edits and merges them by result index", () => {
  const storage = new Map<string, string>();
  Object.assign(globalThis, {
    window: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    },
  });
  const taskId = "task-1";
  let draft = updateLayerizeDraft(taskId, null, {
    index: 2,
    bbox: { x: 0.2, y: 0.1, w: 0.4, h: 0.3 },
  });
  draft = updateLayerizeDraft(taskId, draft, {
    index: 2,
    editable: {
      kind: "vector",
      color: "#ff0000",
      borderRadius: 0,
      borderWidth: 0,
      borderColor: "#00000000",
    },
    textMode: "font",
  });
  assert.equal(writeLayerizeDraft(draft), true);

  assert.equal(layerizeDraftKey(taskId), "berryon:layerize-edits:v1:task-1");
  assert.deepEqual(readLayerizeDraft(taskId), draft);
  assert.deepEqual(applyLayerizeDraft([{ index: 2, name: "Card" }], draft), [
    {
      index: 2,
      name: "Card",
      bbox: { x: 0.2, y: 0.1, w: 0.4, h: 0.3 },
      editable: {
        kind: "vector",
        color: "#ff0000",
        borderRadius: 0,
        borderWidth: 0,
        borderColor: "#00000000",
      },
      textMode: "font",
    },
  ]);

  clearLayerizeDraft(taskId);
  assert.equal(readLayerizeDraft(taskId), null);
});

test("rejects malformed persisted layer edits at the storage boundary", () => {
  const storage = new Map<string, string>();
  Object.assign(globalThis, {
    window: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    },
  });
  storage.set(
    layerizeDraftKey("unsafe"),
    JSON.stringify({
      version: 1,
      taskId: "unsafe",
      layers: [{ index: 0, layoutBounds: { x: 0, y: 0, width: "100vw", height: 20 } }],
    }),
  );
  assert.equal(readLayerizeDraft("unsafe"), null);

  storage.set(
    layerizeDraftKey("unsafe"),
    JSON.stringify({
      version: 1,
      taskId: "unsafe",
      layers: [{ index: 0, editable: { kind: "text", text: 42 } }],
    }),
  );
  assert.equal(readLayerizeDraft("unsafe"), null);
});

test("reports storage failures so callers can keep edits in memory", () => {
  Object.assign(globalThis, {
    window: {
      localStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error("quota exceeded");
        },
        removeItem: () => {
          throw new Error("storage disabled");
        },
      },
    },
  });
  const draft = updateLayerizeDraft("task-2", null, { index: 0, hidden: true });
  assert.equal(writeLayerizeDraft(draft), false);
  assert.equal(clearLayerizeDraft("task-2"), false);
  assert.deepEqual(applyLayerizeDraft([{ index: 0 }], draft), [{ index: 0, hidden: true }]);
});
