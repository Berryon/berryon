import assert from "node:assert/strict";
import test from "node:test";
import { NODE_FLOW_IMAGE_MODELS } from "./node-flow-image-models";
import { createNodeFlowImagePreferences } from "./node-flow-image-preferences";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings";

test("every listed model is selectable at any count; one-image models fall back to 1x", () => {
  const preferences = createNodeFlowImagePreferences();
  for (const model of NODE_FLOW_IMAGE_MODELS) {
    for (const count of [1, 2, 4] as const) {
      const candidate = preferences.forModel(model.id, count);
      assert.ok(candidate, `${model.id} at ${count}x has no settings`);
      // The picker selects exactly this draft, so it must be runnable.
      resolveNodeFlowImageGeneration(
        { draft: { prompt: "", count: candidate.count, image: candidate.image } },
        0,
      );
      const keepsCount = model.supportsN || model.fixedOutputCount !== undefined;
      assert.equal(candidate.count, keepsCount ? count : 1, model.id);
    }
  }
});

test("Midjourney restores HD and its matching resolution together", () => {
  let value: string | null = null;
  const storage = {
    getItem: () => value,
    setItem: (_key: string, data: string) => {
      value = data;
    },
  };
  const model = "midjourney-v8.2";
  const preferences = createNodeFlowImagePreferences(storage);
  preferences.rememberEdit(model, {
    image: {
      imageSize: "2K",
      midjourneyOptions: { hd: true, raw: true, referenceStrength: 1 },
    },
  });
  for (const pref of [preferences, createNodeFlowImagePreferences(storage)]) {
    const restored = pref.forModel(model, 1);
    assert.equal(restored?.image.imageSize, "2K");
    assert.equal(restored?.image.midjourneyOptions?.hd, true);
    assert.equal(restored?.image.midjourneyOptions?.raw, true);
  }
});

test("a self-host image default yields to the last selected model", () => {
  let value: string | null = null;
  const storage = {
    getItem: () => value,
    setItem: (_key: string, data: string) => {
      value = data;
    },
  };
  const prefs = () => createNodeFlowImagePreferences(storage, "nano-banana-2");
  assert.equal(prefs().forNewNode().image.model, "nano-banana-2");
  prefs().rememberModel("seedream-5-lite");
  assert.equal(prefs().forNewNode().image.model, "seedream-5-lite");
});
