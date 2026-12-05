import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("gpt-image-2 is the first consumer of MarketingStyleTryout and passes model/generate/styles/copy", () => {
  const page = readFileSync(
    new URL("../../../src/pages/public/gpt-image-2.tsx", import.meta.url),
    "utf8",
  );
  const tryout = readFileSync(new URL("./MarketingStyleTryout.tsx", import.meta.url), "utf8");
  assert.match(page, /MarketingStyleTryout/);
  assert.match(page, /generate=\{generateMarketingToolImage\}/);
  assert.match(page, /modelId=\{page\.modelId/);
  assert.match(page, /styles=\{gptImage2TryoutStyles\}/);
  assert.match(page, /copy=\{modelGeneratorCopy\[locale\]\}/);
  assert.equal(page.includes('from "@/components/public/model-generator"'), false);
  assert.match(tryout, /generateImage=\{generate\}/);
  assert.match(tryout, /modelId=\{modelId\}/);
  assert.match(tryout, /MarketingStylePicker/);
  assert.match(tryout, /applyMarketingTryoutStyle/);
});
