import assert from "node:assert/strict";
import test from "node:test";
import { MARKETING_LOCALES } from "../lib/i18n";
import { gptImage2PilotAssets } from "./gpt-image-2-pilot-assets";
import { gptImage2EditorialCopy } from "./locales/gpt-image-2-pilot";
import { getModelPageBySlug } from "./models";

const serumPattern = /serum|botanical|Aurel|精华|セラム|세럼/i;

test("GPT Image 2 pilot assets retain unique tracked requests", () => {
  const assets = Object.values(gptImage2PilotAssets);
  assert.equal(assets.length, 4);
  assert.equal(new Set(assets.map((asset) => asset.requestId)).size, assets.length);
  assert.ok(
    assets.every(
      (asset) =>
        asset.src.startsWith("/prompts/real/") || asset.src.startsWith("/home-capabilities/"),
    ),
  );
  assert.ok(assets.every((asset) => !serumPattern.test(asset.src)));
  assert.ok(
    assets.every((asset) => !/comparison-infographic|framework-matrix-card/.test(asset.src)),
  );
});

test("GPT Image 2 page copy and related prompts stay serum-free", () => {
  const page = getModelPageBySlug("gpt-image-2");
  assert.ok(page);
  assert.ok(!page.relatedPrompts.includes("botanical-serum-studio"));
  assert.ok(!page.relatedPrompts.includes("social-ad-variant-board"));
  assert.ok(!page.relatedPrompts.includes("paid-social-hook-frame"));
  assert.ok(!page.relatedPrompts.includes("comparison-infographic"));
  assert.ok(!page.relatedPrompts.includes("framework-matrix-card"));
  assert.ok(page.relatedPrompts.includes("archive-e-commerce-main-image-ice-cold-cola-splash-ad"));
  assert.ok(page.relatedPrompts.includes("coffee-table-editorial"));
  for (const locale of MARKETING_LOCALES) {
    const blob = JSON.stringify(gptImage2EditorialCopy[locale]);
    assert.equal(serumPattern.test(blob), false, `${locale} editorial leaked serum copy`);
  }
});
