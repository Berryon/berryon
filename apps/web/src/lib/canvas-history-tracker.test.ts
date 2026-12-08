import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type CanvasHistoryEntry,
  pushCanvasHistoryEntry,
  summarizeStoreChanges,
} from "./canvas-history-tracker";

test("prepends entries without mutating the input and bounds the history", () => {
  const entry: CanvasHistoryEntry = {
    action: "add",
    summary: "Added image",
    timestamp: 0,
    id: "first",
  };
  const original = [entry];
  assert.deepEqual(
    pushCanvasHistoryEntry(original, { ...entry, id: "next" }, 1).map((e) => e.id),
    ["next"],
  );
  assert.deepEqual(original, [entry]);
});
test("includes only shapes when summarizing mixed store changes", () => {
  const image = { typeName: "shape", type: "image" };
  const blank = { added: {}, updated: {}, removed: {} };
  assert.equal(summarizeStoreChanges({ ...blank, added: { a: { typeName: "asset" } } }), null);
  assert.deepEqual(summarizeStoreChanges({ ...blank, updated: { a: [image, image] } }), {
    action: "update",
    summary: "Updated image",
    count: 1,
  });
  assert.deepEqual(
    summarizeStoreChanges({
      ...blank,
      added: { a: image },
      removed: { b: image, c: { typeName: "camera" } },
    }),
    { action: "batch", summary: "Changed 2 shapes", count: 2 },
  );
});
