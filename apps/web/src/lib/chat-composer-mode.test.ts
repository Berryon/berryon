import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolveProjectComposerMode } from "./chat-composer-mode";

test("composer mode prefers a valid stored preference, then project default, then legacy fallback", () => {
  assert.equal(
    resolveProjectComposerMode("p", JSON.stringify({ p: "agent" }), "generate-video"),
    "agent",
  );
  assert.equal(
    resolveProjectComposerMode("p", JSON.stringify({ p: "invalid" }), "generate-video"),
    "generate-video",
  );
  assert.equal(resolveProjectComposerMode("p", null), "generate-image");
});

test("corrupt stored mode data falls back without throwing", () => {
  assert.equal(resolveProjectComposerMode("p", "{"), "generate-image");
  assert.equal(resolveProjectComposerMode("p", JSON.stringify(["agent"]), null), "generate-image");
});
