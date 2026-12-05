import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MODEL_REGISTRY, quoteImageCredits } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  gptImage26Asset,
  gptImage26Examples,
  gptImage26Hero,
  gptImage26MotionExamples,
  gptImage26Og,
  gptImage26Stills,
  gptImage26Transparent,
  gptImage26Vector,
} from "../../../marketing/data/gpt-image-2-6";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import GptImage26Page, { handle, meta } from "./gpt-image-2-6";

const route = "/gpt-image-2-6";
const bannedPattern =
  /best-in-class|state-of-the-art|world's best|#1 |industry-leading|outperforms|benchmark score/i;

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

test("gpt-image-2-6 is an English-only indexable model launch page", () => {
  const entry = publicRouteEntries.find((item) => item.id === "gpt-image-2-6");
  assert.ok(entry);
  assert.equal(entry.path, "gpt-image-2-6");
  assert.equal(entry.module, "pages/public/gpt-image-2-6.tsx");
  assert.ok("locales" in entry);
  assert.deepEqual(entry.locales, []);
  assert.deepEqual(handle, { indexable: true });
  assert.ok(publicPrerenderPaths.includes(route));
  for (const locale of ["zh-CN", "ja", "ko"]) {
    assert.equal(publicPrerenderPaths.includes(`/${locale}${route}`), false, locale);
  }

  const html = renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [route] }, createElement(GptImage26Page)),
  );

  assert.match(html, /<h1[^>]*>\s*GPT Image 2\.6 image generator\s*<\/h1>/);
  for (const testId of [
    "gpt-image-2-6-hero",
    "gpt-image-2-6-whats-new",
    "gpt-image-2-6-motion",
    "gpt-image-2-6-formats",
    "gpt-image-2-6-parameters",
    "gpt-image-2-6-credits",
    "gpt-image-2-6-gallery",
    "gpt-image-2-6-edit",
    "gpt-image-2-6-comparison",
    "gpt-image-2-6-related",
  ]) {
    assert.ok(html.includes(`data-testid="${testId}"`), testId);
  }

  // Real examples render: animated GIFs, stills, and the edit before/after pair.
  for (const example of gptImage26MotionExamples) {
    assert.ok(html.includes(marketingAssetUrl(example.src)), example.id);
    assert.match(example.src, /\.gif$/);
  }
  for (const still of gptImage26Stills) {
    assert.ok(html.includes(marketingAssetUrl(still.src)), still.id);
  }
  for (const example of gptImage26Examples) {
    if (example.id === "chair-edit") {
      assert.ok(html.includes(marketingAssetUrl(gptImage26Asset("edit-before"))), "edit-before");
      assert.ok(html.includes(marketingAssetUrl(gptImage26Asset("edit-after"))), "edit-after");
    }
  }
  assert.ok(html.includes(marketingAssetUrl(gptImage26Hero.src)));
  assert.ok(html.includes(marketingAssetUrl(gptImage26Hero.stillSrc)));

  // The runnable generator exposes the model picker and defaults to Flare.
  assert.ok(html.includes('id="model-generator"'));
  assert.match(html, /id="gpt-image-2-6-model"/);
  assert.ok(html.includes(`>${IMAGE_MODEL_REGISTRY["gpt-image-2.6-flare"].name}<`));
  for (const title of ["Product Mug", "Poster Text", "Editorial Portrait"]) {
    assert.ok(html.includes(escaped(title)), title);
  }

  // Credit table cells match the live quote path.
  const creditRow = (width: number, height: number, quality: "low" | "medium" | "high") =>
    quoteImageCredits({ height, modelId: "gpt-image-2.6-flare", quality, width }).finalCredits;
  const fourKRow = html.slice(html.indexOf("3840 × 2160", html.indexOf("gpt-image-2-6-credits")));
  for (const quality of ["low", "medium", "high"] as const) {
    const value = creditRow(3840, 2160, quality);
    assert.ok(fourKRow.slice(0, 700).includes(`>${value}<`), `3840x2160 ${quality} quote ${value}`);
  }
  assert.equal(creditRow(3840, 2160, "high"), 20);
  assert.equal(creditRow(1024, 1024, "low"), 2);
  assert.equal(creditRow(1024, 1024, "medium"), 4);

  // FAQ and related links.
  for (const [question] of [
    "What is GPT Image 2.6?",
    "Is GPT Image 2.6 the default model?",
    "Should I use Flare or Sunburst?",
    "What sizes can I request?",
    "How much does one image cost?",
    "Can I generate more than one image per run?",
    "Can I edit an existing image?",
    "Do I need markup to get a good edit?",
    "Can I generate an animated GIF?",
    "How are GIFs billed?",
    "Does GPT Image 2.6 support SVG and transparent backgrounds?",
  ]) {
    assert.ok(html.includes(escaped(question)), question);
  }
  // The launch page presents 2.6 as the current default image model.
  assert.ok(html.includes("default image model"));
  assert.ok(html.includes("rendered at 3840 × 2160"));
  assert.ok(html.includes("Default image model on Berryon"));
  assert.ok(html.includes("Animated GIF output"));
  assert.ok(html.includes(marketingAssetUrl(gptImage26Vector)));
  assert.ok(html.includes(marketingAssetUrl(gptImage26Transparent)));
  assert.ok(html.includes("SVG vectors and transparency"));
  assert.ok(html.includes("How are GIFs billed?"));

  for (const href of [
    "/gpt-image-2-5",
    "/gpt-image-2",
    "/gpt-image-2-vs-nano-banana-2",
    "/prompts",
  ]) {
    assert.ok(html.includes(`href="${href}"`), href);
  }

  // JSON-LD: SoftwareApplication + FAQPage.
  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 2);
  assert.ok(html.includes('"@type":"SoftwareApplication"'));
  assert.ok(html.includes('"@type":"FAQPage"'));
  assert.ok(html.includes(`"url":"https://berryon.ai${route}"`));
  assert.ok(html.includes(`"urlTemplate":"https://berryon.ai${route}#model-generator"`));

  // No unverifiable benchmark or competitor-style wording.
  assert.equal(bannedPattern.test(html), false);

  const metadata = meta({ location: { pathname: route } } as Parameters<typeof meta>[0]) ?? [];
  const metaEntries = metadata as Array<Record<string, unknown>>;
  const title = String(metaEntries.find((item) => typeof item.title === "string")?.title ?? "");
  assert.equal(title, "GPT Image 2.6: Animated GIFs, 4K Images, Edits | Berryon");
  const beforeBrand = title.split("|")[0]?.trim() ?? "";
  assert.ok(beforeBrand.length > 0 && beforeBrand.length <= 60, beforeBrand);
  const serialized = JSON.stringify(metadata);
  assert.ok(serialized.includes('"canonical","href":"https://berryon.ai/gpt-image-2-6"'));
  assert.ok(serialized.includes('hrefLang":"en"'));
  assert.ok(serialized.includes(marketingAssetUrl(gptImage26Og)));
  assert.ok(serialized.includes('"name":"description"'));
  assert.equal(bannedPattern.test(serialized), false);
  const description = metaEntries.find((item) => item.name === "description")?.content as string;
  assert.ok(description.length > 0 && description.length <= 160, String(description.length));
});

test("gpt-image-2-6 asset helper resolves the published paths", () => {
  assert.equal(gptImage26Asset("hero-still"), "/gpt-image-2-6/hero-still.webp");
  assert.equal(gptImage26Og, "/gpt-image-2-6/og.webp");
  assert.equal(gptImage26Hero.width, 896);
  assert.equal(gptImage26Hero.height, 504);
  assert.equal(gptImage26Hero.frames, 16);
  assert.equal(gptImage26Hero.frameMs, 110);
  assert.equal(gptImage26Hero.stillSrc, "/gpt-image-2-6/hero-still.webp");
  assert.equal(gptImage26Hero.renderWidth, 3840);
  assert.equal(gptImage26Hero.renderHeight, 2160);
  assert.deepEqual(
    gptImage26Examples.map((example) => example.id),
    ["product-mug", "poster-text", "editorial-portrait", "chair-edit"],
  );
  assert.deepEqual(
    gptImage26Stills.map((still) => still.id),
    ["hero-still", "chrome-still"],
  );
  assert.deepEqual(
    gptImage26MotionExamples.map((example) => example.id),
    ["mascot-wave", "mascot-hop", "mug-steam", "type-move", "bottle-spin"],
  );
  for (const example of gptImage26Examples) {
    assert.match(gptImage26Asset(example.after), /^\/gpt-image-2-6\/[a-z-]+\.webp$/);
    assert.ok(example.prompt.length > 40);
  }
  for (const example of gptImage26MotionExamples) {
    assert.match(example.src, /^\/gpt-image-2-6\/[a-z-]+\.gif$/);
    assert.ok(example.prompt.length > 40);
    assert.ok(example.frames >= 2 && example.frames <= 64);
  }
});
