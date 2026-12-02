import assert from "node:assert/strict";
import test from "node:test";
import { imageDisplayState, usesNativeImageRenderer } from "./image-display-state";

test("finished bindings hand display over to the image request even with stale generating metadata", () => {
  for (const binding of ["applied", "succeeded"] as const) {
    for (const bytes of ["loading", "error", "ready"] as const) {
      assert.equal(imageDisplayState("generating", binding, bytes), bytes);
    }
  }
});

test("only pending work and legacy in-flight placeholders indicate generation", () => {
  assert.equal(imageDisplayState("uploaded", "pending", "ready"), "generating");
  for (const source of ["generating", "decomposing"] as const) {
    assert.equal(imageDisplayState(source, undefined, "ready"), "generating");
  }
  for (const task of ["failed", "cancelled"] as const) {
    assert.equal(imageDisplayState("generating", task, "loading"), task);
  }
  assert.equal(imageDisplayState("draft", undefined, "loading"), "draft");
  assert.equal(imageDisplayState("uploaded", undefined, "error"), "error");
});

test("unnamed finished images retain native crop rendering", () => {
  for (const task of [undefined, "succeeded", "applied"] as const) {
    assert.ok(usesNativeImageRenderer("", "ai-generated", task));
    assert.ok(!usesNativeImageRenderer("Named image", "ai-generated", task));
    for (const source of ["draft", "generating", "decomposing"] as const) {
      assert.ok(!usesNativeImageRenderer("", source, task));
    }
  }
  for (const task of ["pending", "failed", "cancelled"] as const) {
    assert.ok(!usesNativeImageRenderer("", "ai-generated", task));
  }
});
