import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const modelSelectSource = readFileSync(resolve(import.meta.dirname, "model-select.tsx"), "utf8");

test("model select marks member-only models with an explanatory premium state", () => {
  assert.match(modelSelectSource, /canUseModelWithPlan/);
  assert.match(modelSelectSource, /getFirstAllowedModel/);
  assert.match(modelSelectSource, /openSubscriptionDialog/);
  assert.match(modelSelectSource, /TooltipContent/);
  assert.match(modelSelectSource, /LockSimpleIcon/);
  assert.match(modelSelectSource, /modelSelect\.memberOnly/);
  assert.match(modelSelectSource, /modelSelect\.premiumLabel/);
  assert.match(modelSelectSource, /if \(isLocked\) \{/);
  assert.match(modelSelectSource, /setOpen\(false\)/);
  assert.doesNotMatch(modelSelectSource, /\sdisabled=\{isLocked\}/);
  assert.doesNotMatch(modelSelectSource, /cursor-not-allowed/);
});

test("model select quotes fixed-output image models with their actual result count", () => {
  assert.match(modelSelectSource, /resolveImageOutputCount/);
  assert.match(
    modelSelectSource,
    /numberOfImages: resolveImageOutputCount\(model as ImageModelConfig, 1\)/,
  );
});

test("model select marks every active launch model instead of a hardcoded one", () => {
  assert.match(modelSelectSource, /getLaunchModelIds/);
  assert.match(modelSelectSource, /useActiveReleaseCampaigns\(Number\.POSITIVE_INFINITY\)/);
  assert.match(modelSelectSource, /launchModelIds\.has\(model\.id\)/);
  assert.doesNotMatch(modelSelectSource, /model\.id === "seedream-5\.5"/);
});
