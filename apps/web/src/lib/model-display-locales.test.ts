import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MODEL_LIST, VIDEO_MODEL_LIST } from "@repo/shared";
import i18next from "i18next";
import { canvas as enCanvas } from "../locales/en/canvas";
import { nodeFlow as enNodeFlow } from "../locales/en/node-flow";
import { canvas as zhCanvas } from "../locales/zh-CN/canvas";
import { nodeFlow as zhNodeFlow } from "../locales/zh-CN/node-flow";
import { getModelDescriptionKey, modelMenuName } from "./model-display";
import { NODE_FLOW_IMAGE_MODELS } from "./node-flow-image-models";

/** Every shipped web locale. Adding a locale here makes the checks below cover it. */
const LOCALES = {
  en: { canvas: enCanvas, nodeFlow: enNodeFlow },
  "zh-CN": { canvas: zhCanvas, nodeFlow: zhNodeFlow },
} as const;

async function translatorFor(language: keyof typeof LOCALES) {
  const instance = i18next.createInstance();
  await instance.init({
    lng: language,
    // No fallback: a key missing in this locale must surface here, not borrow English.
    fallbackLng: false,
    resources: { [language]: LOCALES[language] },
    defaultNS: "canvas",
    interpolation: { escapeValue: false },
  });
  return instance.getFixedT(language, "canvas");
}

const KEY_LIKE = /^[A-Za-z0-9_]+(\.[A-Za-z0-9_-]+)+$/;

for (const language of Object.keys(LOCALES) as (keyof typeof LOCALES)[]) {
  test(`${language}: every registry model has a display name and a description`, async () => {
    const t = await translatorFor(language);
    for (const model of [...IMAGE_MODEL_LIST, ...VIDEO_MODEL_LIST]) {
      const name = modelMenuName(model, (key) => t(key));
      assert.ok(name.trim(), `${language}: ${model.id} has no display name`);
      assert.doesNotMatch(name, KEY_LIKE, `${language}: ${model.id} shows the raw key ${name}`);
      const descriptionKey = getModelDescriptionKey(model);
      assert.ok(descriptionKey, `${model.id} has no description key`);
      const description = t(descriptionKey);
      assert.notEqual(description, descriptionKey, `${language}: ${model.id} has no description`);
      assert.ok(description.trim(), `${language}: ${model.id} has an empty description`);
    }
  });
}

test("node canvas model names come from the registry, not a separate key map", () => {
  // The old node canvas catalogue kept its own `models.*` name keys; a model added to the
  // catalogue without a key showed `models.nanoBanana3`. Names now come from the registry.
  for (const { nodeFlow } of Object.values(LOCALES)) {
    assert.equal("models" in nodeFlow, false);
  }
  for (const model of NODE_FLOW_IMAGE_MODELS) {
    assert.ok(IMAGE_MODEL_LIST.includes(model), `${model.id} is not a registry model`);
  }
});
