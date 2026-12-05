import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  hotelLobbyAiAssets,
  hotelLobbyAiExamples,
  hotelLobbyAiOg,
} from "../../../marketing/data/hotel-lobby-ai-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import HotelLobbyAiPage, { handle, meta } from "./hotel-lobby-ai";

const competitorPattern = /two photos, one orange booth|trading bars at one hanging mic/i;
const route = "/hotel-lobby-ai";

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

test("hotel-lobby-ai is an English-only runnable trend page", () => {
  const entry = publicRouteEntries.find((item) => item.id === "hotel-lobby-ai");
  assert.ok(entry);
  assert.equal(entry.path, "hotel-lobby-ai");
  assert.equal(entry.module, "pages/public/hotel-lobby-ai.tsx");
  assert.ok("locales" in entry);
  assert.deepEqual(entry.locales, []);
  assert.deepEqual(handle, { indexable: true });

  assert.ok(publicPrerenderPaths.includes(route));
  for (const locale of ["zh-CN", "ja", "ko"]) {
    assert.equal(publicPrerenderPaths.includes(`/${locale}${route}`), false, locale);
  }

  const html = renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [route] }, createElement(HotelLobbyAiPage)),
  );

  assert.match(html, /<h1[^>]*>\s*Hotel Lobby AI Video Generator\s*<\/h1>/);
  assert.ok(html.includes('data-testid="hotel-lobby-ai-hero"'));
  assert.ok(html.includes('data-testid="hotel-lobby-ai-steps"'));
  assert.ok(html.includes('data-testid="hotel-lobby-ai-variants"'));
  assert.ok(html.includes('data-testid="hotel-lobby-ai-examples"'));
  assert.ok(html.includes('data-testid="hotel-lobby-ai-publishing"'));
  assert.ok(html.includes('data-testid="hotel-lobby-ai-song"'));
  assert.ok(html.includes('data-testid="hotel-lobby-ai-related"'));

  // The CTA anchors to the live generator block rendered by MarketingVideoGenerator.
  assert.ok(html.includes('id="model-generator"'));
  assert.ok(html.includes('href="#model-generator"'));
  assert.ok(html.includes('href="#examples"'));
  assert.ok(html.includes(">4s<"));
  assert.ok(html.includes(">9:16<"));
  assert.ok(html.includes(">480p<"));
  assert.ok(html.includes("Vertical 9:16 photoreal clip"));
  assert.ok(html.includes("all-orange studio set"));
  assert.ok(html.includes("Seedance 2.0"));

  // Own photos are the primary flow: unified 2-slot reference dock plus an explicit consent gate.
  assert.ok(html.includes('type="file"'));
  assert.ok(html.includes("multiple"));
  assert.ok(html.includes(">0/2<"));
  assert.ok(html.includes('data-testid="marketing-video-reference-uploads"'));
  assert.ok(html.includes('data-testid="marketing-video-private-avatar-mode"'));
  assert.ok(html.includes('data-testid="private-avatar-photos-mode"'));
  assert.ok(html.includes('data-testid="private-avatar-presets-mode"'));
  assert.ok(html.includes("Use your own photos"));
  assert.ok(html.includes("No photos — AI duo"));
  assert.ok(html.includes('id="hotel-lobby-ai-private-avatar-consent"'));
  assert.ok(html.includes('id="hotel-lobby-ai-private-avatar-consent" required'));
  assert.ok(html.includes("public figure or celebrity"));
  assert.ok(html.includes("private-likeness review"));
  // Review timing and the no-charge guarantees stay explicit (no "instant review" promise).
  assert.ok(html.includes("after about 90 seconds"));
  assert.ok(html.includes("Nothing is charged"));

  // Hub, steps, variants, publishing tips and FAQ copy all render.
  for (const text of [
    "How it works",
    "Upload two photos and confirm permission",
    "Wait for the provider review, then the render",
    "Three ways to fill the two slots",
    "Two real runs",
    "Before you post",
    "What is the Hotel Lobby AI trend?",
    "Can I use my own photos?",
    "How long does the photo review take?",
    "What happens if the review refuses my photos?",
    "What happens to my uploaded photos?",
    "The song, the set, and the audio",
    "What song is the Hotel Lobby AI trend?",
    "Can I use the original song in the clip?",
    "Why does the downloaded file have no sound?",
  ]) {
    assert.ok(html.includes(escaped(text)), text);
  }

  // Both published examples render as videos with their posters.
  for (const example of hotelLobbyAiExamples) {
    assert.ok(html.includes(marketingAssetUrl(example.src)), example.src);
    assert.ok(html.includes(marketingAssetUrl(example.poster)), example.poster);
  }
  assert.match(html, /aspect-\[9\/16\]/g);

  // Related pages link to the real public routes.
  for (const href of [
    "/ai-video-generator",
    "/seedance-2-5",
    "/seedance-2-0",
    "/kling-4-0",
    "/photo-to-anime",
    "/ai-film-generator",
  ]) {
    assert.ok(html.includes(`href="${href}"`), href);
  }

  // SoftwareApplication + FAQPage JSON-LD.
  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 2);
  assert.ok(html.includes('"@type":"SoftwareApplication"'));
  assert.ok(html.includes('"@type":"FAQPage"'));
  assert.ok(html.includes(`"url":"https://berryon.ai${route}"`));
  assert.ok(html.includes(`"urlTemplate":"https://berryon.ai${route}#model-generator"`));

  assert.equal(competitorPattern.test(html), false);

  const metadata = meta({ location: { pathname: route } } as Parameters<typeof meta>[0]) ?? [];
  const metaEntries = metadata as Array<Record<string, unknown>>;
  const title = String(metaEntries.find((entry) => typeof entry.title === "string")?.title ?? "");
  assert.equal(title, "Hotel Lobby AI: Two Photos to a 4-Second Clip | Berryon");
  const beforeBrand = String(title).split("|")[0]?.trim() ?? "";
  assert.ok(beforeBrand.length > 0 && beforeBrand.length <= 60, beforeBrand);
  const serialized = JSON.stringify(metadata);
  assert.ok(serialized.includes('"canonical","href":"https://berryon.ai/hotel-lobby-ai"'));
  assert.ok(serialized.includes('hrefLang":"en"'));
  assert.ok(serialized.includes("hotel-lobby-ai/og.webp"));
  assert.ok(serialized.includes('"name":"description"'));
  assert.equal(competitorPattern.test(serialized), false);
});

test("hotel-lobby-ai assets stay on the published example paths", () => {
  assert.deepEqual(Object.keys(hotelLobbyAiAssets), ["couple", "pets", "og"]);
  assert.deepEqual(
    hotelLobbyAiExamples.map((example) => example.id),
    ["couple", "pets"],
  );
  assert.equal(hotelLobbyAiOg.id, "og");
  for (const example of hotelLobbyAiExamples) {
    assert.match(example.src, /^\/hotel-lobby-ai\/[a-z]+\.mp4$/);
    assert.match(example.poster, /^\/hotel-lobby-ai\/[a-z]+-poster\.webp$/);
    assert.equal(example.generated, true);
    assert.ok(example.width > 0 && example.height > 0);
  }
  for (const asset of [...hotelLobbyAiExamples, hotelLobbyAiOg]) {
    assert.equal(marketingAssetUrl(asset.src).endsWith(asset.src), true, asset.src);
  }
});
