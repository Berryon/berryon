import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  animateOldPhotosAssets,
  animateOldPhotosExamples,
  animateOldPhotosOg,
} from "../../../marketing/data/animate-old-photos-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import AnimateOldPhotosPage, { handle, meta } from "./animate-old-photos";

const route = "/animate-old-photos";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test("animate-old-photos is an English-only runnable trend page", () => {
  const entry = publicRouteEntries.find((item) => item.id === "animate-old-photos");
  assert.ok(entry);
  assert.equal(entry.path, "animate-old-photos");
  assert.equal(entry.module, "pages/public/animate-old-photos.tsx");
  assert.ok("locales" in entry);
  assert.deepEqual(entry.locales, []);
  assert.deepEqual(handle, { indexable: true });

  assert.ok(publicPrerenderPaths.includes(route));
  for (const locale of ["zh-CN", "ja", "ko"]) {
    assert.equal(publicPrerenderPaths.includes(`/${locale}${route}`), false, locale);
  }

  const html = renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [route] }, createElement(AnimateOldPhotosPage)),
  );

  assert.match(html, new RegExp(`<h1[^>]*>\\s*${escapeRegExp("Animate an Old Photo")}\\s*</h1>`));
  assert.ok(html.includes('data-testid="animate-old-photos"'));
  assert.ok(html.includes('data-testid="animate-old-photos-hero"'));
  assert.ok(html.includes('data-testid="animate-old-photos-steps"'));
  assert.ok(html.includes('data-testid="animate-old-photos-examples"'));
  assert.ok(html.includes('data-testid="animate-old-photos-publishing"'));
  assert.ok(html.includes('data-testid="animate-old-photos-related"'));
  assert.ok(html.includes('id="model-generator"'));
  assert.ok(html.includes('href="#model-generator"'));
  assert.ok(html.includes(">4s<"));
  assert.ok(html.includes(">9:16<"));
  assert.ok(html.includes(">480p<"));
  assert.ok(html.includes("Seedance 2.0"));
  assert.ok(
    html.includes(
      "Animate this old family photograph with subtle natural motion: one slow blink, a slight head turn and a small smile, camera completely locked. Keep the original faces, clothing, room, wallpaper, photo border and framing unchanged; no color shift, no extra people, no text.",
    ),
  );
  // Own-photo mode: two upload slots plus the required consent gate.
  assert.equal((html.match(/type="file"/g) ?? []).length, 1);
  assert.ok(html.includes('data-testid="marketing-video-reference-uploads"'));
  assert.ok(html.includes('data-testid="marketing-video-private-avatar-mode"'));
  assert.ok(html.includes('id="animate-old-photos-private-avatar-consent"'));
  assert.ok(html.includes("private-likeness review"));

  for (const text of [
    "How it works",
    "Example runs",
    "Before you post",
    "What is the Animate an Old Photo trend?",
    "Can I use my own photos?",
    "Why is the clip four seconds long?",
    "Why does the downloaded file have no sound?",
    "What does one run cost?",
    "How long does the photo review take?",
    "What happens if the review refuses my photos?",
  ]) {
    assert.ok(html.includes(text), text);
  }

  for (const example of animateOldPhotosExamples) {
    assert.ok(html.includes(marketingAssetUrl(example.src)), example.src);
    assert.ok(html.includes(marketingAssetUrl(example.poster)), example.poster);
  }
  assert.match(html, /aspect-\[9\/16\]/g);

  for (const href of ["/ai-video-generator", "/seedance-2-0", "/seedream-5-5"]) {
    assert.ok(html.includes(`href="${href}"`), href);
  }

  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 2);
  assert.ok(html.includes('"@type":"SoftwareApplication"'));
  assert.ok(html.includes('"@type":"FAQPage"'));
  assert.ok(html.includes('"url":"https://berryon.ai/animate-old-photos"'));

  const metadata = meta({ location: { pathname: route } } as Parameters<typeof meta>[0]) ?? [];
  const metaEntries = metadata as Array<Record<string, unknown>>;
  const title = String(metaEntries.find((entry) => typeof entry.title === "string")?.title ?? "");
  assert.equal(title, "Animate Old Photos: Bring a Still Photo to Life | Berryon");
  const serialized = JSON.stringify(metadata);
  assert.ok(serialized.includes('"canonical","href":"https://berryon.ai/animate-old-photos"'));
  assert.ok(serialized.includes('hrefLang":"en"'));
  assert.ok(serialized.includes("/animate-old-photos/og.webp"));
  assert.ok(serialized.includes('"name":"description"'));
});

test("animate-old-photos assets stay on the published example paths", () => {
  assert.deepEqual(
    animateOldPhotosExamples.map((example) => example.id),
    ["mother-blink", "daughter-smile"],
  );
  assert.equal(animateOldPhotosOg.id, "og");
  for (const example of animateOldPhotosExamples) {
    assert.match(example.src, /^\/animate-old-photos\/[a-z0-9-]+\.mp4$/);
    assert.match(example.poster, /^\/animate-old-photos\/[a-z0-9-]+-poster\.webp$/);
    assert.equal(example.generated, true);
    assert.ok(example.width > 0 && example.height > 0);
  }
  assert.equal(animateOldPhotosAssets.motherBlink.id, "mother-blink");
  for (const asset of [...animateOldPhotosExamples, animateOldPhotosOg]) {
    assert.equal(marketingAssetUrl(asset.src).endsWith(asset.src), true, asset.src);
  }
});
