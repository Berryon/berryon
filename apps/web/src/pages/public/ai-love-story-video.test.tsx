import assert from "node:assert/strict";
import test from "node:test";
import { quoteVideoCredits } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  aiLoveStoryVideoAssets,
  aiLoveStoryVideoExamples,
  aiLoveStoryVideoOg,
} from "../../../marketing/data/ai-love-story-video-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import AiLoveStoryVideoPage, { handle, meta } from "./ai-love-story-video";

const route = "/ai-love-story-video";
const bannedPattern =
  /best-in-class|state-of-the-art|world's best|#1 |industry-leading|outperforms|benchmark score|guaranteed/i;

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

test("ai-love-story-video is an English-only runnable trend page", () => {
  // The Lead registers the route at release time; assert it once present.
  const entry = publicRouteEntries.find((item) => item.id === "ai-love-story-video");
  if (entry) {
    assert.equal(entry.path, "ai-love-story-video");
    assert.equal(entry.module, "pages/public/ai-love-story-video.tsx");
    assert.ok("locales" in entry);
    assert.deepEqual(entry.locales, []);
    assert.ok(publicPrerenderPaths.includes(route));
    for (const locale of ["zh-CN", "ja", "ko"]) {
      assert.equal(publicPrerenderPaths.includes(`/${locale}${route}`), false, locale);
    }
  }
  assert.deepEqual(handle, { indexable: true });

  const html = renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [route] }, createElement(AiLoveStoryVideoPage)),
  );

  assert.match(html, /<h1[^>]*>\s*AI Love Story Video Generator\s*<\/h1>/);
  for (const testId of [
    "ai-love-story-video-hero",
    "ai-love-story-video-steps",
    "ai-love-story-video-styles",
    "ai-love-story-video-examples",
    "ai-love-story-video-review",
    "ai-love-story-video-credits",
    "ai-love-story-video-related",
  ]) {
    assert.ok(html.includes(`data-testid="${testId}"`), testId);
  }

  // Hero example plays the couple clip and uses its poster.
  assert.ok(html.includes(marketingAssetUrl(aiLoveStoryVideoAssets.couple.src)));
  assert.ok(html.includes(marketingAssetUrl(aiLoveStoryVideoAssets.couple.poster)));

  // Runnable generator: Seedance 2.0, 9:16, 4s, 480p, silent, two-photo private-avatar flow.
  assert.ok(html.includes('id="model-generator"'));
  assert.ok(html.includes('href="#model-generator"'));
  assert.ok(html.includes(">4s<"));
  assert.ok(html.includes(">9:16<"));
  assert.ok(html.includes(">480p<"));
  assert.ok(html.includes('type="file"'));
  assert.ok(html.includes("multiple"));
  assert.ok(html.includes(">0/2<"));
  assert.ok(html.includes('data-testid="marketing-video-reference-uploads"'));
  assert.ok(html.includes('id="ai-love-story-video-private-avatar-consent"'));
  assert.ok(html.includes('id="ai-love-story-video-private-avatar-consent" required'));
  assert.ok(html.includes("public figure or celebrity"));
  assert.ok(html.includes("private-likeness review"));
  assert.ok(html.includes("after about 90 seconds"));
  assert.ok(html.includes("charges nothing"));
  assert.ok(html.includes("softly lit room"));
  // Story-style preset chips stay visible in the photo flow (approved component flag).
  for (const title of ["Couple", "Proposal", "Wedding"]) {
    assert.ok(html.includes(`>${title}</button>`), title);
  }

  // Credits note uses the same live quote path as the generator.
  const quote = quoteVideoCredits({
    duration: 4,
    modelId: "seedance-2.0",
    resolution: "480p",
  }).finalCredits;
  assert.ok(html.includes(`${quote} credits`), `quote ${quote}`);

  // Both published examples render as videos with their posters.
  for (const example of aiLoveStoryVideoExamples) {
    assert.ok(html.includes(marketingAssetUrl(example.src)), example.src);
    assert.ok(html.includes(marketingAssetUrl(example.poster)), example.poster);
  }
  assert.match(html, /aspect-\[9\/16\]/g);

  for (const text of [
    "How it works",
    "Three story styles",
    "Two real runs",
    "What the provider review checks",
    "What one run costs",
  ]) {
    assert.ok(html.includes(escaped(text)), text);
  }

  for (const [question] of [
    "Do both people need a photo?",
    "Can I use pets?",
    "Where does the sound come from?",
    "What does the provider's review check?",
    "How long does the review take?",
    "Whose photos am I allowed to upload?",
  ]) {
    assert.ok(html.includes(escaped(question)), question);
  }

  for (const href of [
    "/hotel-lobby-ai",
    "/angry-dance-filter",
    "/ai-avatar-video",
    "/gpt-image-2-6",
  ]) {
    assert.ok(html.includes(`href="${href}"`), href);
  }

  // SoftwareApplication + FAQPage JSON-LD.
  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 2);
  assert.ok(html.includes('"@type":"SoftwareApplication"'));
  assert.ok(html.includes('"@type":"FAQPage"'));
  assert.ok(html.includes(`"url":"https://berryon.ai${route}"`));
  assert.ok(html.includes(`"urlTemplate":"https://berryon.ai${route}#model-generator"`));

  assert.equal(bannedPattern.test(html), false);

  const metadata = meta({ location: { pathname: route } } as Parameters<typeof meta>[0]) ?? [];
  const metaEntries = metadata as Array<Record<string, unknown>>;
  const title = String(metaEntries.find((item) => typeof item.title === "string")?.title ?? "");
  assert.equal(title, "AI Love Story Video From Photos: 4-Second Clip | Berryon");
  const beforeBrand = title.split("|")[0]?.trim() ?? "";
  assert.ok(beforeBrand.length > 0 && beforeBrand.length <= 60, beforeBrand);
  const serialized = JSON.stringify(metadata);
  assert.ok(serialized.includes('"canonical","href":"https://berryon.ai/ai-love-story-video"'));
  assert.ok(serialized.includes('hrefLang":"en"'));
  assert.ok(serialized.includes(marketingAssetUrl(aiLoveStoryVideoOg.src)));
  assert.ok(serialized.includes('"name":"description"'));
  assert.equal(bannedPattern.test(serialized), false);
});

test("ai-love-story-video assets stay on the published example paths", () => {
  assert.deepEqual(Object.keys(aiLoveStoryVideoAssets), ["couple", "proposal", "og"]);
  assert.deepEqual(
    aiLoveStoryVideoExamples.map((example) => example.id),
    ["couple", "proposal"],
  );
  assert.equal(aiLoveStoryVideoOg.id, "og");
  for (const example of aiLoveStoryVideoExamples) {
    assert.match(example.src, /^\/ai-love-story-video\/[a-z]+\.mp4$/);
    assert.match(example.poster, /^\/ai-love-story-video\/[a-z]+-poster\.webp$/);
    assert.equal(example.generated, true);
    assert.equal(example.width, 720);
    assert.equal(example.height, 1280);
  }
  for (const asset of [...aiLoveStoryVideoExamples, aiLoveStoryVideoOg]) {
    assert.equal(marketingAssetUrl(asset.src).endsWith(asset.src), true, asset.src);
  }
});
