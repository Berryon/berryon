import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("chat panel keeps composer visually separated from the message stream", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");

  assert.match(source, /border-t border-border\/80/);
  assert.match(source, /focus-visible:ring-1 focus-visible:ring-ring/);
  assert.match(source, /bg-muted\/\[0\.48\]/);
  assert.match(source, /hsl\(var\(--background\)\/0\.12\)/);
});
