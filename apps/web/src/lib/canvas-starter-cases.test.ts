import assert from "node:assert/strict";
import test from "node:test";
import { starterCases as enStarterCases } from "../locales/en/starter-cases";
import { starterCases as zhStarterCases } from "../locales/zh-CN/starter-cases";
import {
  buildCanvasStarterRoute,
  CANVAS_STARTER_CASES,
  getCanvasStarterCase,
} from "./canvas-starter-cases";

function getTranslation(messages: Record<string, unknown>, key: string) {
  let value: unknown = messages;
  for (const part of key.split(".")) {
    if (!value || typeof value !== "object" || !(part in value)) {
      return undefined;
    }
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}

test("canvas starter cases expose a default actionable board", () => {
  const starterCase = getCanvasStarterCase("aurel-leaf-serum");

  assert.equal(starterCase?.id, "aurel-leaf-serum");
  assert.equal(starterCase?.featured, true);
  assert.ok(starterCase?.blocks.some((block) => block.kind === "brief"));
  assert.ok(starterCase?.blocks.some((block) => block.kind === "reference"));
  assert.ok(starterCase?.blocks.some((block) => block.kind === "task"));
  assert.ok(starterCase?.blocks.some((block) => block.kind === "result"));
});

test("canvas starter route preserves the project id and starter case id", () => {
  const route = buildCanvasStarterRoute("92c67574-5acf-43b9-a62b-0f6c62c3d0d2", "aurel-leaf-serum");

  assert.equal(route, "/canvas/92c67574-5acf-43b9-a62b-0f6c62c3d0d2?starterCase=aurel-leaf-serum");
});

test("canvas starter case identifiers are unique", () => {
  const ids = CANVAS_STARTER_CASES.map((starterCase) => starterCase.id);

  assert.equal(new Set(ids).size, ids.length);
});

test("canvas starter case translation keys exist in English and Chinese", () => {
  const locales = [enStarterCases, zhStarterCases];

  for (const starterCase of CANVAS_STARTER_CASES) {
    const caseKeys = [
      starterCase.titleKey,
      starterCase.descriptionKey,
      starterCase.projectNameKey,
      ...starterCase.tagKeys.map((tagKey) => `tags.${tagKey}`),
    ];
    const blockKeys = starterCase.blocks.flatMap((block) => [block.titleKey, block.bodyKey]);

    for (const key of [...caseKeys, ...blockKeys]) {
      for (const messages of locales) {
        assert.equal(typeof getTranslation(messages, key), "string", key);
      }
    }
  }
});
