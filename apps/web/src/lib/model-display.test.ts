import { strict as assert } from "node:assert";
import { test } from "node:test";
import { canvas as enCanvas } from "@/locales/en/canvas";
import { canvas as zhCanvas } from "@/locales/zh-CN/canvas";
import { IMAGE_MODEL_LIST, VIDEO_MODEL_LIST } from "@repo/shared";
import {
  IMAGE_MODEL_DISPLAY,
  VIDEO_MODEL_DISPLAY,
  getModelDescriptionKey,
  getModelDisplayName,
} from "./model-display";

function getNestedValue(source: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((current, part) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[part];
  }, source);
}

test("model display maps cover every shared image and video model", () => {
  assert.deepEqual(
    Object.keys(IMAGE_MODEL_DISPLAY).sort(),
    IMAGE_MODEL_LIST.map((model) => model.id).sort(),
  );
  assert.deepEqual(
    Object.keys(VIDEO_MODEL_DISPLAY).sort(),
    VIDEO_MODEL_LIST.map((model) => model.id).sort(),
  );
});

test("model display description keys exist in English and Chinese canvas locales", () => {
  for (const model of IMAGE_MODEL_LIST) {
    const key = getModelDescriptionKey(model);
    assert.ok(key, `missing display map for ${model.id}`);
    assert.equal(typeof getNestedValue(enCanvas, key), "string", `missing en ${key}`);
    assert.equal(typeof getNestedValue(zhCanvas, key), "string", `missing zh-CN ${key}`);
  }

  for (const model of VIDEO_MODEL_LIST) {
    const key = getModelDescriptionKey(model);
    assert.ok(key, `missing display map for ${model.id}`);
    assert.equal(typeof getNestedValue(enCanvas, key), "string", `missing en ${key}`);
    assert.equal(typeof getNestedValue(zhCanvas, key), "string", `missing zh-CN ${key}`);
  }
});

test("getModelDescriptionKey does not throw for an unmapped runtime model", () => {
  const key = getModelDescriptionKey({
    id: "runtime-model",
    name: "Runtime Model",
    provider: "fal",
    supportedDurations: [5],
    supportedAspectRatios: ["16:9"],
  } as never);

  assert.equal(key, undefined);
});

test("getModelDisplayName resolves registered names and hides routing prefixes for unknown ids", () => {
  assert.equal(getModelDisplayName("nano-banana-2"), "Nano Banana 2");
  assert.equal(getModelDisplayName("gpt-image-2"), "GPT-Image-2");
  assert.equal(getModelDisplayName("fal/test-model"), "test-model");
  assert.equal(getModelDisplayName("runtime-model"), "runtime-model");
});
