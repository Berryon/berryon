import assert from "node:assert/strict";
import test from "node:test";
import { getSelectionTools } from "./selection-tools";

test("text, media and general object tools follow the entire selection independently", () => {
  for (const [types, expected] of [
    [[], null],
    [["text"], "text"],
    [["text", "text"], "text"],
    [["image"], "media"],
    [["image", "video"], "media"],
    [["text", "image"], "objects"],
    [["geo", "image", "image"], "objects"],
    [["geo", "geo"], "objects"],
    [["group"], "objects"],
    [["geo"], null],
    [["vector-box"], null],
    [["vector-box", "vector-box"], "objects"],
  ] as const) {
    assert.equal(getSelectionTools(types.map((type) => ({ type }))), expected, types.join(" + "));
  }
});
