import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  aiImageModelsForFashionAssets,
  aiImageModelsForFashionOg,
} from "../../../marketing/data/ai-image-models-for-fashion-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import AiImageModelsForFashionPage, { meta } from "./ai-image-models-for-fashion";

const route = "/ai-image-models-for-fashion";
const bannedPattern =
  /best-in-class|state-of-the-art|world's best|#1 |industry-leading|benchmark score/i;

test("fashion model guide renders the job guide, comparison, examples and FAQ", () => {
  const html = renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [route] },
      createElement(AiImageModelsForFashionPage),
    ),
  );

  assert.match(
    html,
    /<h1[^>]*>[\s\S]*Best AI image models for fashion and brand content[\s\S]*<\/h1>/,
  );
  for (const job of [
    "Campaign graphics with text",
    "Editorial consistency",
    "Garment and reference edits",
    "Product mockups",
  ]) {
    assert.ok(html.includes(job), job);
  }
  for (const model of [
    "GPT Image 2.6 Flare",
    "GPT Image 2.6 Sunburst",
    "GPT Image 2.5 Flare",
    "SeedDream 5 Pro",
    "FLUX.3 Image",
    "Nano Banana 2",
    "Midjourney 8.2",
  ]) {
    assert.ok(html.includes(model), model);
  }
  for (const src of [
    aiImageModelsForFashionAssets.editorial.src,
    aiImageModelsForFashionAssets.campaignText.src,
    aiImageModelsForFashionAssets.productMockup.src,
    aiImageModelsForFashionAssets.garmentBefore.src,
    aiImageModelsForFashionAssets.garmentAfter.src,
  ]) {
    assert.ok(html.includes(marketingAssetUrl(src)), src);
  }
  assert.ok(html.includes('data-testid="comparison"'));
  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 2);
  assert.ok(html.includes('"@type":"Article"'));
  assert.ok(html.includes('"@type":"FAQPage"'));
  for (const question of [
    "Which model should I use for fashion campaigns?",
    "How much does one image cost?",
    "Can I edit a photo instead of generating a new one?",
    "Do I need to worry about likeness rights?",
  ]) {
    assert.ok(html.includes(question), question);
  }
  assert.equal(bannedPattern.test(html), false);
  const metadata = meta({ location: { pathname: route } } as Parameters<typeof meta>[0]) ?? [];
  const serialized = JSON.stringify(metadata);
  assert.ok(
    serialized.includes('"canonical","href":"https://berryon.ai/ai-image-models-for-fashion"'),
  );
  assert.ok(serialized.includes(marketingAssetUrl(aiImageModelsForFashionOg.src)));
});
