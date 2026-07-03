import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const modelSelectSource = readFileSync(resolve(import.meta.dirname, "model-select.tsx"), "utf8");

test("model select marks member-only models with an explanatory premium state", () => {
  assert.match(modelSelectSource, /canUseModelWithPlan/);
  assert.match(modelSelectSource, /getFirstAllowedModel/);
  assert.match(modelSelectSource, /aria-disabled=\{isLocked\}/);
  assert.match(modelSelectSource, /TooltipContent/);
  assert.match(modelSelectSource, /LockSimpleIcon/);
  assert.match(modelSelectSource, /modelSelect\.memberOnly/);
  assert.match(modelSelectSource, /modelSelect\.premiumLabel/);
  assert.match(modelSelectSource, /if \(isLocked\) return/);
  assert.doesNotMatch(modelSelectSource, /\sdisabled=\{isLocked\}/);
});
