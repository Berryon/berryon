import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  aiDanceGeneratorAssets,
  aiDanceGeneratorExamples,
  aiDanceGeneratorOg,
} from "../../../marketing/data/ai-dance-generator-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import AiDanceGeneratorPage, { handle, meta } from "./ai-dance-generator";

const route = "/ai-dance-generator";

test("ai-dance-generator is an English-only runnable trend page", () => {
  const entry = publicRouteEntries.find((item) => item.id === "ai-dance-generator");
  assert.ok(entry);
  assert.equal(entry.path, "ai-dance-generator");
  assert.equal(entry.module, "pages/public/ai-dance-generator.tsx");
  assert.ok("locales" in entry);
  assert.deepEqual(entry.locales, []);
  assert.deepEqual(handle, { indexable: true });

  assert.ok(publicPrerenderPaths.includes(route));
  for (const locale of ["zh-CN", "ja", "ko"]) {
    assert.equal(publicPrerenderPaths.includes(`/${locale}${route}`), false, locale);
  }

  const html = renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [route] }, createElement(AiDanceGeneratorPage)),
  );

  assert.match(html, /<h1[^>]*>\s*AI Dance Generator\s*<\/h1>/);
  assert.ok(html.includes('data-testid="ai-dance-generator"'));
  assert.ok(html.includes('data-testid="ai-dance-generator-hero"'));
  assert.ok(html.includes('data-testid="ai-dance-generator-steps"'));
  assert.ok(html.includes('data-testid="ai-dance-generator-examples"'));
  assert.ok(html.includes('data-testid="ai-dance-generator-publishing"'));
  assert.ok(html.includes('data-testid="ai-dance-generator-related"'));
  assert.ok(html.includes('id="model-generator"'));
  assert.ok(html.includes(">4s<"));
  assert.ok(html.includes(">9:16<"));
  assert.ok(html.includes(">480p<"));
  assert.ok(html.includes("Seedance 2.0"));
  // Own-photo mode: unified 2-slot reference dock plus the required consent gate.
  assert.ok(html.includes('type="file"'));
  assert.ok(html.includes("multiple"));
  assert.ok(html.includes(">0/2<"));
  assert.ok(html.includes('data-testid="marketing-video-reference-uploads"'));
  assert.ok(html.includes('data-testid="marketing-video-private-avatar-mode"'));
  assert.ok(html.includes('id="ai-dance-generator-private-avatar-consent"'));
  assert.ok(html.includes("private-likeness review"));

  for (const text of [
    "How to make a dance clip",
    "Example runs",
    "Before you post",
    "What does an AI dance generator do?",
    "Do I need two photos?",
    "Can I choose the dance style?",
    "Why is the clip silent?",
  ]) {
    assert.ok(html.includes(text), text);
  }

  for (const example of aiDanceGeneratorExamples) {
    assert.ok(html.includes(marketingAssetUrl(example.src)), example.src);
    assert.ok(html.includes(marketingAssetUrl(example.poster)), example.poster);
  }
  assert.match(html, /aspect-\[9\/16\]/g);

  for (const href of [
    "/angry-dance-filter",
    "/ai-video-generator",
    "/seedance-2-5",
    "/ai-avatar-video",
  ]) {
    assert.ok(html.includes(`href="${href}"`), href);
  }

  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 2);
  assert.ok(html.includes('"@type":"SoftwareApplication"'));
  assert.ok(html.includes('"@type":"FAQPage"'));
  assert.ok(html.includes('"url":"https://berryon.ai/ai-dance-generator"'));

  const metadata = meta({ location: { pathname: route } } as Parameters<typeof meta>[0]) ?? [];
  const metaEntries = metadata as Array<Record<string, unknown>>;
  const title = String(metaEntries.find((entry) => typeof entry.title === "string")?.title ?? "");
  assert.equal(title, "AI Dance Generator: Photos or Presets to a 4-Second Clip | Berryon");
  const serialized = JSON.stringify(metadata);
  assert.ok(serialized.includes('"canonical","href":"https://berryon.ai/ai-dance-generator"'));
  assert.ok(serialized.includes('hrefLang":"en"'));
  assert.ok(serialized.includes("/ai-dance-generator/og.webp"));
  assert.ok(serialized.includes('"name":"description"'));
});

test("ai-dance-generator assets stay on the published example paths", () => {
  assert.deepEqual(
    aiDanceGeneratorExamples.map((example) => example.id),
    ["solo", "duo"],
  );
  assert.equal(aiDanceGeneratorOg.id, "og");
  for (const example of aiDanceGeneratorExamples) {
    assert.match(example.src, /^\/ai-dance-generator\/[a-z0-9-]+\.mp4$/);
    assert.match(example.poster, /^\/ai-dance-generator\/[a-z0-9-]+-poster\.webp$/);
    assert.equal(example.generated, true);
    assert.ok(example.width > 0 && example.height > 0);
  }
  assert.equal(aiDanceGeneratorAssets.solo.id, "solo");
  for (const asset of [...aiDanceGeneratorExamples, aiDanceGeneratorOg]) {
    assert.equal(marketingAssetUrl(asset.src).endsWith(asset.src), true, asset.src);
  }
});
