import assert from "node:assert/strict";
import test from "node:test";
import {
  NODE_FLOW_DEFAULT_BATCH_RESULT_MODE,
  parseNodeFlowBatchResultMode,
  readNodeFlowBatchResultMode,
  subscribeNodeFlowBatchResultMode,
  writeNodeFlowBatchResultMode,
} from "./node-flow-batch-result-preferences.ts";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

test("parses only the supported batch result modes", () => {
  assert.equal(parseNodeFlowBatchResultMode("tile"), "tile");
  assert.equal(parseNodeFlowBatchResultMode("stack"), "stack");
  for (const value of [null, undefined, "", "TILE", "flat", 0, {}]) {
    assert.equal(parseNodeFlowBatchResultMode(value), null);
  }
});

test("reads the persisted mode and falls back to tile for missing or damaged values", () => {
  assert.equal(readNodeFlowBatchResultMode(fakeStorage()), NODE_FLOW_DEFAULT_BATCH_RESULT_MODE);
  assert.equal(
    readNodeFlowBatchResultMode(fakeStorage({ "berryon:node-flow:batch-result-mode:v1": "stack" })),
    "stack",
  );
  assert.equal(
    readNodeFlowBatchResultMode(fakeStorage({ "berryon:node-flow:batch-result-mode:v1": "flat" })),
    "tile",
  );
});

test("falls back to the default when storage access throws", () => {
  const storage = {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("denied");
    },
  };
  assert.equal(readNodeFlowBatchResultMode(storage), "tile");
  assert.equal(writeNodeFlowBatchResultMode("stack", storage), false);
});

test("writes the mode, notifies subscribers and reports storage failures", () => {
  const storage = fakeStorage();
  let notifications = 0;
  const unsubscribe = subscribeNodeFlowBatchResultMode(() => {
    notifications += 1;
  });
  assert.equal(writeNodeFlowBatchResultMode("stack", storage), true);
  assert.equal(storage.data.get("berryon:node-flow:batch-result-mode:v1"), "stack");
  assert.equal(notifications, 1);
  unsubscribe();
  assert.equal(writeNodeFlowBatchResultMode("tile", storage), true);
  assert.equal(notifications, 1);
  assert.equal(writeNodeFlowBatchResultMode("tile", null), false);
});
