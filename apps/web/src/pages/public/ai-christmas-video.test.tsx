import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  aiChristmasVideoAssets,
  aiChristmasVideoExamples,
  aiChristmasVideoOg,
} from "../../../marketing/data/ai-christmas-video-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import AiChristmasVideoPage, { handle, meta } from "./ai-christmas-video";

const route = "/ai-christmas-video";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test("ai-christmas-video is an English-only runnable trend page", () => {
  const entry = publicRouteEntries.find((item) => item.id === "ai-christmas-video");
  assert.ok(entry);
  assert.equal(entry.path, "ai-christmas-video");
  assert.equal(entry.module, "pages/public/ai-christmas-video.tsx");
  assert.ok("locales" in entry);
  assert.deepEqual(entry.locales, []);
  assert.deepEqual(handle, { indexable: true });

  assert.ok(publicPrerenderPaths.includes(route));
  for (const locale of ["zh-CN", "ja", "ko"]) {
    assert.equal(publicPrerenderPaths.includes(`/${locale}${route}`), false, locale);
  }

  const html = renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [route] }, createElement(AiChristmasVideoPage)),
  );

  assert.match(
    html,
    new RegExp(`<h1[^>]*>\\s*${escapeRegExp("AI Christmas Video Generator")}\\s*</h1>`),
  );
  assert.ok(html.includes('data-testid="ai-christmas-video"'));
  assert.ok(html.includes('data-testid="ai-christmas-video-hero"'));
  assert.ok(html.includes('data-testid="ai-christmas-video-steps"'));
  assert.ok(html.includes('data-testid="ai-christmas-video-examples"'));
  assert.ok(html.includes('data-testid="ai-christmas-video-publishing"'));
  assert.ok(html.includes('data-testid="ai-christmas-video-related"'));
  assert.ok(html.includes('id="model-generator"'));
  assert.ok(html.includes('href="#model-generator"'));
  assert.ok(html.includes(">4s<"));
  assert.ok(html.includes(">9:16<"));
  assert.ok(html.includes(">480p<"));
  assert.ok(html.includes("Seedance 2.0"));
  assert.ok(
    html.includes(
      "Vertical 9:16 photoreal Christmas scene, one continuous take: a quiet village street at dusk under falling snow, warm light glowing in the shop windows, a slow forward camera push, soft natural color, no text, no captions, no logos. Silent clip.",
    ),
  );
  // AI-cast mode: no upload inputs, presets instead.
  assert.equal((html.match(/type="file"/g) ?? []).length, 0);
  assert.ok(html.includes("Snowy street"));

  for (const text of [
    "How it works",
    "Example runs",
    "Before you post",
    "What can I make with an AI Christmas video?",
    "Does it add music or a voice-over?",
    "Why is the clip four seconds long?",
    "Can I put my own family photos in the clip?",
    "What does one run cost?",
  ]) {
    assert.ok(html.includes(text), text);
  }

  for (const example of aiChristmasVideoExamples) {
    assert.ok(html.includes(marketingAssetUrl(example.src)), example.src);
    assert.ok(html.includes(marketingAssetUrl(example.poster)), example.poster);
  }
  assert.match(html, /aspect-\[9\/16\]/g);

  for (const href of ["/ai-video-generator", "/seedance-2-0", "/ai-love-story-video", "/prompts"]) {
    assert.ok(html.includes(`href="${href}"`), href);
  }

  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 2);
  assert.ok(html.includes('"@type":"SoftwareApplication"'));
  assert.ok(html.includes('"@type":"FAQPage"'));
  assert.ok(html.includes('"url":"https://berryon.ai/ai-christmas-video"'));

  const metadata = meta({ location: { pathname: route } } as Parameters<typeof meta>[0]) ?? [];
  const metaEntries = metadata as Array<Record<string, unknown>>;
  const title = String(metaEntries.find((entry) => typeof entry.title === "string")?.title ?? "");
  assert.equal(title, "AI Christmas Video Generator — Silent 4-Second Holiday Clips | Berryon");
  const serialized = JSON.stringify(metadata);
  assert.ok(serialized.includes('"canonical","href":"https://berryon.ai/ai-christmas-video"'));
  assert.ok(serialized.includes('hrefLang":"en"'));
  assert.ok(serialized.includes("/ai-christmas-video/og.webp"));
  assert.ok(serialized.includes('"name":"description"'));
});

test("ai-christmas-video assets stay on the published example paths", () => {
  assert.deepEqual(
    aiChristmasVideoExamples.map((example) => example.id),
    ["street", "card"],
  );
  assert.equal(aiChristmasVideoOg.id, "og");
  for (const example of aiChristmasVideoExamples) {
    assert.match(example.src, /^\/ai-christmas-video\/[a-z0-9-]+\.mp4$/);
    assert.match(example.poster, /^\/ai-christmas-video\/[a-z0-9-]+-poster\.webp$/);
    assert.equal(example.generated, true);
    assert.ok(example.width > 0 && example.height > 0);
  }
  assert.equal(aiChristmasVideoAssets.street.id, "street");
  for (const asset of [...aiChristmasVideoExamples, aiChristmasVideoOg]) {
    assert.equal(marketingAssetUrl(asset.src).endsWith(asset.src), true, asset.src);
  }
});
