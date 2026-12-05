import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  aiAvatarVideoAssets,
  aiAvatarVideoExamples,
  aiAvatarVideoOg,
} from "../../../marketing/data/ai-avatar-video-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import AiAvatarVideoPage, { handle, meta } from "./ai-avatar-video";

const route = "/ai-avatar-video";
// Positive claims we must never make about this flow.
const bannedClaimPattern =
  /guaranteed|perfect lip[- ]?sync|any celebrity|free credits|instant review|voice cloning/i;

test("ai-avatar-video is an indexable English avatar talking-head page", () => {
  assert.deepEqual(handle, { indexable: true });

  const html = renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [route] }, createElement(AiAvatarVideoPage)),
  );

  assert.match(html, /<h1[^>]*>\s*AI Avatar Generator\s*<\/h1>/);
  for (const testId of [
    "ai-avatar-video",
    "ai-avatar-video-hero",
    "ai-avatar-video-what",
    "ai-avatar-video-use-cases",
    "ai-avatar-video-steps",
    "ai-avatar-video-presets",
    "ai-avatar-video-examples",
    "ai-avatar-video-review",
    "ai-avatar-video-credits",
    "ai-avatar-video-related",
  ]) {
    assert.ok(html.includes(`data-testid="${testId}"`), testId);
  }

  // CTA anchors to the live generator block rendered by MarketingVideoGenerator.
  assert.ok(html.includes('id="model-generator"'));
  assert.ok(html.includes('href="#model-generator"'));
  assert.ok(html.includes('href="#examples"'));
  assert.ok(html.includes(">4s<"));
  assert.ok(html.includes(">9:16<"));
  assert.ok(html.includes(">480p<"));
  assert.ok(html.includes("talking-head clip"));
  assert.ok(html.includes("Seedance 2.0"));

  // One photo is the primary flow: a single upload slot plus the explicit consent gate.
  assert.equal((html.match(/type="file"/g) ?? []).length, 1);
  assert.ok(html.includes('data-testid="marketing-video-reference-uploads"'));
  assert.ok(html.includes('data-testid="marketing-video-private-avatar-mode"'));
  assert.ok(html.includes('data-testid="private-avatar-photos-mode"'));
  assert.ok(html.includes('data-testid="private-avatar-presets-mode"'));
  assert.ok(html.includes("Use your own photo"));
  assert.ok(html.includes("No photo — AI avatar"));
  assert.ok(html.includes('id="ai-avatar-video-private-avatar-consent"'));
  assert.ok(html.includes('id="ai-avatar-video-private-avatar-consent" required'));
  assert.ok(html.includes("public figure or celebrity"));
  assert.ok(html.includes("private-likeness review"));
  // Review timing and the no-charge guarantees stay explicit (no "instant review" promise).
  assert.ok(html.includes("after about 90 seconds"));
  assert.ok(html.includes("charges no credits"));
  assert.ok(html.includes("does not charge credits"));

  for (const text of [
    "What this page makes",
    "Where a silent avatar clip works",
    "Presenter",
    "UGC ad host",
    "Explainer",
    "How it works",
    "Upload one clear front-facing photo",
    "Describe the scene and the line they deliver",
    "Generate a silent 4-second clip",
    "Three framings for a talking-head take",
    "Two real runs",
    "Permission and the private-likeness review",
    "What it costs",
    "AI avatar video FAQ",
    "How does the private-likeness review work?",
    "Can one clip feature more than one person?",
    "Can I upload a celebrity photo?",
    "What about glasses, hats, or accessories?",
    "Where does the audio come from?",
    "Can I use the clip commercially?",
  ]) {
    assert.ok(html.includes(text), text);
  }

  // Both published examples render as videos with their posters.
  for (const example of aiAvatarVideoExamples) {
    assert.ok(html.includes(marketingAssetUrl(example.src)), example.src);
    assert.ok(html.includes(marketingAssetUrl(example.poster)), example.poster);
  }
  assert.match(html, /aspect-\[9\/16\]/g);

  // Related pages link to the real public routes.
  for (const href of [
    "/ai-love-story-video",
    "/hotel-lobby-ai",
    "/gpt-image-2-6",
    "/gpt-image-2-5",
  ]) {
    assert.ok(html.includes(`href="${href}"`), href);
  }

  // SoftwareApplication + FAQPage JSON-LD.
  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 2);
  assert.ok(html.includes('"@type":"SoftwareApplication"'));
  assert.ok(html.includes('"@type":"FAQPage"'));
  assert.ok(html.includes(`"url":"https://berryon.ai${route}"`));
  assert.ok(html.includes(`"urlTemplate":"https://berryon.ai${route}#model-generator"`));

  assert.equal(bannedClaimPattern.test(html), false);

  const metadata = meta({ location: { pathname: route } } as Parameters<typeof meta>[0]) ?? [];
  const metaEntries = metadata as Array<Record<string, unknown>>;
  const title = String(metaEntries.find((entry) => typeof entry.title === "string")?.title ?? "");
  assert.equal(title, "AI Avatar Generator: Talking Avatar Video from a Photo | Berryon");
  const beforeBrand = title.split("|")[0]?.trim() ?? "";
  assert.ok(beforeBrand.length > 0 && beforeBrand.length <= 60, beforeBrand);
  const serialized = JSON.stringify(metadata);
  assert.ok(serialized.includes('"canonical","href":"https://berryon.ai/ai-avatar-video"'));
  assert.ok(serialized.includes('hrefLang":"en"'));
  assert.ok(serialized.includes("ai-avatar-video/og.webp"));
  assert.ok(serialized.includes('"name":"description"'));
  assert.equal(serialized.includes("hotel-lobby-ai/og.webp"), false);
  assert.equal(bannedClaimPattern.test(serialized), false);
});

test("ai-avatar-video assets stay on the published example paths", () => {
  assert.deepEqual(Object.keys(aiAvatarVideoAssets), ["presenter", "explainer", "og"]);
  assert.deepEqual(
    aiAvatarVideoExamples.map((example) => example.id),
    ["presenter", "explainer"],
  );
  assert.equal(aiAvatarVideoOg.id, "og");
  for (const example of aiAvatarVideoExamples) {
    assert.match(example.src, /^\/ai-avatar-video\/[a-z]+\.mp4$/);
    assert.match(example.poster, /^\/ai-avatar-video\/[a-z]+-poster\.webp$/);
    assert.equal(example.generated, true);
    assert.equal(example.width, 720);
    assert.equal(example.height, 1280);
  }
  assert.equal(aiAvatarVideoOg.src, "/ai-avatar-video/og.webp");
  assert.equal(aiAvatarVideoOg.width, 1200);
  assert.equal(aiAvatarVideoOg.height, 630);
  for (const asset of [...aiAvatarVideoExamples, aiAvatarVideoOg]) {
    assert.equal(marketingAssetUrl(asset.src).endsWith(asset.src), true, asset.src);
  }
});
