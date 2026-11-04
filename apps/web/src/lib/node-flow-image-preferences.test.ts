import assert from "node:assert/strict";
import test from "node:test";
import type { NodeFlowImageDraft } from "@repo/shared";
import { getNodeFlowImageModelDefaults } from "./node-flow-image-models.ts";
import {
  createNodeFlowImagePreferences,
  type NodeFlowImagePreferencePatch,
} from "./node-flow-image-preferences.ts";

const key = "berryon:node-flow:image-preferences:v1";
const lite: NodeFlowImageDraft = {
  model: "seedream-5-lite",
  aspectRatio: "1:1",
  imageSize: "2K",
};

function storage(initial: unknown = null) {
  const values = new Map<string, string>();
  if (initial !== null) values.set(key, JSON.stringify(initial));
  const writes: string[] = [];
  return {
    values,
    writes,
    getItem(name: string) {
      return values.get(name) ?? null;
    },
    setItem(name: string, value: string) {
      assert.equal(name, key);
      writes.push(value);
      values.set(name, value);
    },
  };
}

function persisted(modelConfigs: unknown, image: unknown = "seedream-5-lite") {
  return { version: 1, lastUsedModels: { image }, modelConfigs };
}

test("cold preferences use captured Lite defaults and need no browser storage", () => {
  assert.deepEqual(createNodeFlowImagePreferences().forNewNode(), { image: lite, count: 1 });
  const local = storage();
  assert.deepEqual(createNodeFlowImagePreferences(local).forNewNode(), { image: lite, count: 1 });
  assert.equal(local.writes.length, 0);
});

test("all eight supported catalogue defaults pass the current generation contract", () => {
  const preferences = createNodeFlowImagePreferences();
  for (const model of [
    "seedream-5-lite",
    "seedream-5-pro",
    "seedream-4.5",
    "gpt-image-2",
    "gpt-image-2.5-flare",
    "gpt-image-2.5-sunburst",
    "nano-banana-2",
    "nano-banana-2.1",
  ] as const) {
    assert.deepEqual(preferences.forModel(model, 1), {
      image: getNodeFlowImageModelDefaults(model),
      count: 1,
    });
  }
});

test("model switches restore target parameters and per-model count across reloads", () => {
  const local = storage();
  const preferences = createNodeFlowImagePreferences(local);
  preferences.rememberEdit("seedream-5-lite", {
    image: { imageSize: "3K", aspectRatio: "16:9" },
    count: 2,
  });
  preferences.rememberEdit("gpt-image-2", { image: { quality: "high" }, count: 4 });
  preferences.rememberModel("gpt-image-2");
  const restored = createNodeFlowImagePreferences(local);
  assert.deepEqual(restored.forModel("seedream-5-lite", 3), {
    image: { ...lite, imageSize: "3K", aspectRatio: "16:9" },
    count: 2,
  });
  assert.deepEqual(restored.forNewNode(), {
    image: { ...getNodeFlowImageModelDefaults("gpt-image-2"), quality: "high" },
    count: 4,
  });
});

test("without a remembered count model selection preserves current node count but creation uses one", () => {
  const preferences = createNodeFlowImagePreferences();
  preferences.rememberEdit("nano-banana-2.1", { image: { imageSize: "2K" } });
  preferences.rememberModel("nano-banana-2.1");
  assert.equal(preferences.forModel("nano-banana-2.1", 4)?.count, 4);
  assert.equal(preferences.forNewNode().count, 1);
});

test("editing only changed fields preserves other global fields from another node", () => {
  const local = storage();
  const preferences = createNodeFlowImagePreferences(local);
  preferences.rememberEdit("seedream-5-lite", { image: { imageSize: "3K" }, count: 2 });
  // An older node still has 2K/count1; its ratio edit sends only the explicit patch.
  preferences.rememberEdit("seedream-5-lite", { image: { aspectRatio: "16:9" } });
  assert.deepEqual(preferences.forNewNode(), {
    image: { ...lite, imageSize: "3K", aspectRatio: "16:9" },
    count: 2,
  });
  assert.deepEqual(JSON.parse(local.writes.at(-1) ?? "null").modelConfigs, {
    "seedream-5-lite": { imageSize: "3K", aspectRatio: "16:9", count: 2 },
  });
});

test("a same-value node click can update preferences independently of node history", () => {
  const preferences = createNodeFlowImagePreferences();
  preferences.rememberEdit("seedream-5-lite", { image: { imageSize: "3K" }, count: 2 });
  const oldNode = { image: { ...lite }, count: 1 };
  preferences.rememberEdit("seedream-5-lite", { image: { imageSize: oldNode.image.imageSize } });
  assert.deepEqual(preferences.forNewNode(), { image: lite, count: 2 });
  preferences.rememberEdit("seedream-5-lite", { count: 1 });
  assert.deepEqual(preferences.forNewNode(), oldNode);
});

test("undoing a node edit does not rewind standalone preferences", () => {
  const preferences = createNodeFlowImagePreferences();
  const history = [preferences.forNewNode()];
  preferences.rememberEdit("seedream-5-lite", { image: { imageSize: "3K" }, count: 2 });
  history.push(preferences.forNewNode());
  history.pop();
  assert.deepEqual(history[0], { image: lite, count: 1 });
  assert.deepEqual(preferences.forNewNode(), { image: { ...lite, imageSize: "3K" }, count: 2 });
});

test("remembering a model changes only last model and reading a node does not write", () => {
  const local = storage();
  const preferences = createNodeFlowImagePreferences(local);
  preferences.rememberEdit("seedream-5-lite", { image: { imageSize: "3K" } });
  preferences.rememberModel("gpt-image-2");
  const before = local.writes.at(-1);
  preferences.forModel("seedream-5-lite", 3);
  preferences.forNewNode();
  assert.equal(local.writes.at(-1), before);
  assert.deepEqual(
    JSON.parse(before ?? "null"),
    persisted({ "seedream-5-lite": { imageSize: "3K" } }, "gpt-image-2"),
  );
  preferences.rememberEdit("seedream-5-lite", { count: 4 });
  assert.equal(preferences.forNewNode().image.model, "gpt-image-2");
});

test("unsupported remembered counts are ignored without losing valid parameters", () => {
  const local = storage(
    persisted({ "nano-banana-2.1": { imageSize: "2K", count: 4 } }, "nano-banana-2.1"),
  );
  const preferences = createNodeFlowImagePreferences(local);
  assert.deepEqual(preferences.forNewNode(), {
    image: { model: "nano-banana-2.1", imageSize: "2K", aspectRatio: "auto" },
    count: 1,
  });
  preferences.rememberEdit("nano-banana-2.1", { count: 3 });
  assert.equal(
    JSON.parse(local.writes.at(-1) ?? "null").modelConfigs["nano-banana-2.1"].count,
    undefined,
  );
});

test("corrupt JSON, wrong versions and non-object roots fall back safely", () => {
  for (const value of [
    null,
    [],
    "wrong",
    { version: 9, lastUsedModels: { image: "gpt-image-2" } },
  ]) {
    assert.deepEqual(createNodeFlowImagePreferences(storage(value)).forNewNode(), {
      image: lite,
      count: 1,
    });
  }
  const local = storage();
  local.values.set(key, "{bad json");
  assert.deepEqual(createNodeFlowImagePreferences(local).forNewNode(), { image: lite, count: 1 });
});

test("unknown models and unsupported catalogue entries cannot replace valid model preferences", () => {
  const preferences = createNodeFlowImagePreferences(
    storage(
      persisted(
        {
          unknown: { imageSize: "3K", count: 4 },
          "midjourney-v8.2": { imageSize: "2K", count: 4 },
          "seedream-5-lite": { imageSize: "3K" },
          "gpt-image-2": null,
        },
        "unknown",
      ),
    ),
  );
  assert.deepEqual(preferences.forNewNode(), { image: { ...lite, imageSize: "3K" }, count: 1 });
  assert.equal(preferences.forModel("unknown" as NodeFlowImageDraft["model"], 1), null);
  assert.equal(preferences.forModel("midjourney-v8.2", 1), null);
  preferences.rememberModel("midjourney-v8.2");
  assert.equal(preferences.forNewNode().image.model, "seedream-5-lite");
});

test("invalid or unsupported fields do not poison valid fields in that or another model", () => {
  const preferences = createNodeFlowImagePreferences(
    storage(
      persisted({
        "seedream-5-lite": {
          imageSize: "3K",
          aspectRatio: "wrong",
          quality: "high",
          width: 1024,
          count: 2,
        },
        "gpt-image-2": { quality: "high", width: -1, height: "wrong", imageSize: "2K" },
        "seedream-4.5": { imageSize: "4K", aspectRatio: "1:1", count: "2" },
      }),
    ),
  );
  assert.deepEqual(preferences.forNewNode(), { image: { ...lite, imageSize: "3K" }, count: 2 });
  assert.deepEqual(preferences.forModel("gpt-image-2", 3), {
    image: { ...getNodeFlowImageModelDefaults("gpt-image-2"), quality: "high" },
    count: 3,
  });
  assert.equal(preferences.forModel("seedream-4.5", 1)?.image.aspectRatio, "1:1");
});

test("unsupported dimensions on an Auto model are ignored rather than persisted", () => {
  const local = storage(
    persisted({ "nano-banana-2.1": { width: 1024, height: 1024, imageSize: "2K" } }),
  );
  const preferences = createNodeFlowImagePreferences(local);
  preferences.rememberModel("nano-banana-2.1");
  assert.deepEqual(JSON.parse(local.writes.at(-1) ?? "null").modelConfigs, {
    "nano-banana-2.1": { imageSize: "2K" },
  });
});

test("coupled GPT dimensions and auto remain valid after a storage round trip", () => {
  const local = storage();
  const preferences = createNodeFlowImagePreferences(local);
  preferences.rememberEdit("gpt-image-2", {
    image: { aspectRatio: "16:9", width: 3840, height: 2160, quality: "high" },
  });
  assert.equal(preferences.forModel("gpt-image-2", 1)?.image.width, 3840);
  preferences.rememberEdit("gpt-image-2", {
    image: { aspectRatio: "auto", width: undefined, height: undefined },
  });
  assert.deepEqual(createNodeFlowImagePreferences(local).forModel("gpt-image-2", 1)?.image, {
    model: "gpt-image-2",
    imageSize: "1K",
    aspectRatio: "auto",
    quality: "high",
  });
});

test("storage read and write exceptions preserve usable in-session preferences", () => {
  const preferences = createNodeFlowImagePreferences({
    getItem() {
      throw new Error("blocked");
    },
    setItem() {
      throw new Error("quota");
    },
  });
  assert.deepEqual(preferences.forNewNode(), { image: lite, count: 1 });
  preferences.rememberEdit("seedream-5-lite", { image: { imageSize: "3K" }, count: 2 });
  preferences.rememberModel("seedream-5-lite");
  assert.deepEqual(preferences.forNewNode(), { image: { ...lite, imageSize: "3K" }, count: 2 });
});

test("returned configurations and caller patches are not mutable preference aliases", () => {
  const preferences = createNodeFlowImagePreferences();
  const patch: NodeFlowImagePreferencePatch = { image: { imageSize: "3K" }, count: 2 };
  preferences.rememberEdit("seedream-5-lite", patch);
  if (patch.image) patch.image.imageSize = "2K";
  const first = preferences.forNewNode();
  first.image.imageSize = "2K";
  first.count = 4;
  assert.deepEqual(preferences.forNewNode(), { image: { ...lite, imageSize: "3K" }, count: 2 });
});

test("storage and runtime patches never retain prompts, media, tasks or unknown fields", () => {
  const local = storage(
    persisted({
      "seedream-5-lite": {
        imageSize: "3K",
        prompt: "private",
        model: "gpt-image-2",
        taskId: "task",
        quote: 100,
        media: ["secret"],
        account: "account",
        idempotencyKey: "id",
      },
    }),
  );
  const preferences = createNodeFlowImagePreferences(local);
  preferences.rememberEdit("seedream-5-lite", {
    image: { aspectRatio: "16:9", prompt: "private", media: "secret" },
    run: "run",
    count: 2,
  } as NodeFlowImagePreferencePatch);
  assert.deepEqual(
    JSON.parse(local.writes.at(-1) ?? "null"),
    persisted({
      "seedream-5-lite": { imageSize: "3K", aspectRatio: "16:9", count: 2 },
    }),
  );
});
