import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  angryDanceFilterAssets,
  angryDanceFilterExamples,
  angryDanceFilterOg,
} from "../../../marketing/data/angry-dance-filter-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import AngryDanceFilterPage, { handle, meta } from "./angry-dance-filter";

const route = "/angry-dance-filter";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test("angry-dance-filter is an English-only runnable trend page", () => {
  const entry = publicRouteEntries.find((item) => item.id === "angry-dance-filter");
  assert.ok(entry);
  assert.equal(entry.path, "angry-dance-filter");
  assert.equal(entry.module, "pages/public/angry-dance-filter.tsx");
  assert.ok("locales" in entry);
  assert.deepEqual(entry.locales, []);
  assert.deepEqual(handle, { indexable: true });

  assert.ok(publicPrerenderPaths.includes(route));
  for (const locale of ["zh-CN", "ja", "ko"]) {
    assert.equal(publicPrerenderPaths.includes(`/${locale}${route}`), false, locale);
  }

  const html = renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [route] }, createElement(AngryDanceFilterPage)),
  );

  assert.match(
    html,
    new RegExp(`<h1[^>]*>\\s*${escapeRegExp("Angry Dance AI Video Generator")}\\s*</h1>`),
  );
  assert.ok(html.includes('data-testid="angry-dance-filter"'));
  assert.ok(html.includes('data-testid="angry-dance-filter-hero"'));
  assert.ok(html.includes('data-testid="angry-dance-filter-steps"'));
  assert.ok(html.includes('data-testid="angry-dance-filter-examples"'));
  assert.ok(html.includes('data-testid="angry-dance-filter-publishing"'));
  assert.ok(html.includes('data-testid="angry-dance-filter-related"'));
  assert.ok(html.includes('id="model-generator"'));
  assert.ok(html.includes('href="#model-generator"'));
  assert.ok(html.includes(">4s<"));
  assert.ok(html.includes(">9:16<"));
  assert.ok(html.includes(">480p<"));
  assert.ok(html.includes("Seedance 2.0"));
  assert.ok(
    html.includes(
      "Vertical 9:16 photoreal clip, one continuous take, wide full-body framing: two people stand side by side and perform an exaggerated angry dance routine, stomping, pointing and snapping in time, faces intense. Low chest-height wide-angle lens, slow push-in, flat studio backdrop, no cuts. Silent clip, no text, no captions, no logos.",
    ),
  );
  // Own-photo mode: unified 2-slot reference dock plus the required consent gate.
  assert.ok(html.includes('type="file"'));
  assert.ok(html.includes("multiple"));
  assert.ok(html.includes(">0/2<"));
  assert.ok(html.includes('data-testid="marketing-video-reference-uploads"'));
  assert.ok(html.includes('data-testid="marketing-video-private-avatar-mode"'));
  assert.ok(html.includes('id="angry-dance-filter-private-avatar-consent"'));
  assert.ok(html.includes("private-likeness review"));

  for (const text of [
    "How it works",
    "Example runs",
    "Before you post",
    "What is the Angry Dance trend?",
    "Can I use my own photos?",
    "Why is the clip four seconds long?",
    "Why does the downloaded file have no sound?",
    "What does one run cost?",
    "How long does the photo review take?",
    "What happens if the review refuses my photos?",
  ]) {
    assert.ok(html.includes(text), text);
  }

  for (const example of angryDanceFilterExamples) {
    assert.ok(html.includes(marketingAssetUrl(example.src)), example.src);
    assert.ok(html.includes(marketingAssetUrl(example.poster)), example.poster);
  }
  assert.match(html, /aspect-\[9\/16\]/g);

  for (const href of [
    "/ai-dance-generator",
    "/ai-video-generator",
    "/seedance-2-5",
    "/seedance-2-0",
    "/photo-to-anime",
  ]) {
    assert.ok(html.includes(`href="${href}"`), href);
  }

  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 2);
  assert.ok(html.includes('"@type":"SoftwareApplication"'));
  assert.ok(html.includes('"@type":"FAQPage"'));
  assert.ok(html.includes('"url":"https://berryon.ai/angry-dance-filter"'));

  const metadata = meta({ location: { pathname: route } } as Parameters<typeof meta>[0]) ?? [];
  const metaEntries = metadata as Array<Record<string, unknown>>;
  const title = String(metaEntries.find((entry) => typeof entry.title === "string")?.title ?? "");
  assert.equal(title, "Angry Dance AI Filter: Two Photos to a 4-Second Clip | Berryon");
  const serialized = JSON.stringify(metadata);
  assert.ok(serialized.includes('"canonical","href":"https://berryon.ai/angry-dance-filter"'));
  assert.ok(serialized.includes('hrefLang":"en"'));
  assert.ok(serialized.includes("/angry-dance-filter/og.webp"));
  assert.ok(serialized.includes('"name":"description"'));
});

test("angry-dance-filter assets stay on the published example paths", () => {
  assert.deepEqual(
    angryDanceFilterExamples.map((example) => example.id),
    ["duo", "solo"],
  );
  assert.equal(angryDanceFilterOg.id, "og");
  for (const example of angryDanceFilterExamples) {
    assert.match(example.src, /^\/angry-dance-filter\/[a-z0-9-]+\.mp4$/);
    assert.match(example.poster, /^\/angry-dance-filter\/[a-z0-9-]+-poster\.webp$/);
    assert.equal(example.generated, true);
    assert.ok(example.width > 0 && example.height > 0);
  }
  assert.equal(angryDanceFilterAssets.duo.id, "duo");
  for (const asset of [...angryDanceFilterExamples, angryDanceFilterOg]) {
    assert.equal(marketingAssetUrl(asset.src).endsWith(asset.src), true, asset.src);
  }
});
