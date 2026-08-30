import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("external script content does not round-trip through the markdown serializer", () => {
  const source = readFileSync(new URL("./use-script-editor.ts", import.meta.url), "utf8");

  assert.match(source, /setContent\(content, \{ emitUpdate: false \}\)/);
});
