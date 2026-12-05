import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getLocalizedPublicPath } from "@/lib/public-locale";
import {
  aiMegastructureVideoGallery,
  aiMegastructureVideoOg,
} from "../../../marketing/data/ai-megastructure-video-assets";
import { getAiMegastructureVideoCopy } from "../../../marketing/data/locales/ai-megastructure-video";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import AiMegastructureVideoPage, { meta } from "./ai-megastructure-video";

const serumPattern =
  /serum|botanical essence|botanical-serum|精华液|精油|植物精华|セラム|세럼|Aurel/i;

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

test("ai-megastructure-video lander locks video intent in every locale", () => {
  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath("/ai-megastructure-video", locale);
    const copy = getAiMegastructureVideoCopy(locale);
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [pathname] },
        createElement(AiMegastructureVideoPage),
      ),
    );
    const metadata = meta({ location: { pathname } } as Parameters<typeof meta>[0]);
    assert.ok(metadata);
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === copy.title));
    assert.match(copy.title, /video|视频|動画|영상/i);
    assert.match(copy.h1, /video|视频|動画|영상/i);
    assert.ok(
      metadata.some(
        (entry) =>
          "name" in entry && entry.name === "description" && entry.content === copy.description,
      ),
    );
    assert.ok(
      metadata.some(
        (entry) =>
          "property" in entry &&
          entry.property === "og:image" &&
          String(entry.content).includes(aiMegastructureVideoOg.src),
      ),
    );
    const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "";
    assert.ok(h1.includes(escaped(copy.h1)) || h1.includes(copy.h1), locale);
    assert.ok(html.includes('data-testid="ai-megastructure-video-hero"'), locale);
    assert.ok(html.includes('data-testid="ai-megastructure-video-gallery"'), locale);
    assert.ok(html.includes('data-testid="ai-megastructure-video-credits"'), locale);
    assert.ok(html.includes('data-testid="ai-megastructure-video-deferred"'), locale);
    for (const asset of aiMegastructureVideoGallery) {
      assert.ok(html.includes(asset.src), `${locale} ${asset.src}`);
    }
    assert.ok(html.includes(`href="${getLocalizedPublicPath("/seedance-2-5", locale)}"`), locale);
    assert.ok(html.includes(`href="${getLocalizedPublicPath("/kling-3-0", locale)}"`), locale);
    assert.ok(html.includes(`href="${getLocalizedPublicPath("/megastructure", locale)}"`), locale);
    assert.ok(html.includes('href="/app"'), locale);
    assert.equal(serumPattern.test(html), false, locale);
  }
});
