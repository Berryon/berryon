import assert from "node:assert/strict";
import test from "node:test";
import { keyedMessageSegments, withOccurrenceKeys } from "./list-keys";

test("duplicate values have distinct keys and moving unrelated items preserves them", () => {
  const keys = (items: string[]) => withOccurrenceKeys(items, (item) => item).map(({ key }) => key);
  const [a, b, secondA] = keys(["red", "blue", "red"]);
  assert.notEqual(a, secondA);
  assert.deepEqual(keys(["blue", "red", "red"]), [b, a, secondA]);
  assert.deepEqual(keys(["red", "red"]), [a, secondA]);
});

test("streaming text retains its identity when another segment is inserted and content grows", () => {
  const first = keyedMessageSegments([{ type: "text", content: "Hello" }]);
  const next = keyedMessageSegments([
    { type: "error", message: "retry" },
    { type: "text", content: "Hello world" },
    { type: "text", content: "Hello world" },
  ]);
  assert.equal(first[0].key, next[1].key);
  assert.notEqual(next[1].key, next[2].key);
});
