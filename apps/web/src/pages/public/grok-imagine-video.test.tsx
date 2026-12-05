import assert from "node:assert/strict";
import test from "node:test";
import { VIDEO_MODEL_REGISTRY } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  grokImagineVideoBrandRun,
  grokImagineVideoCanvasModelId,
  grokImagineVideoModelIds,
  grokImagineVideoProof,
  grokImagineVideoRoute,
} from "../../../marketing/data/grok-imagine-video";
import { getGrokImagineVideoCopy } from "../../../marketing/data/locales/grok-imagine-video";
import { getMainNavigation } from "../../../marketing/data/navigation";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import { getPublicRouteLocales } from "../../lib/public-locale";
import * as page from "./grok-imagine-video";

const serumPattern = /serum|botanical|essence|植物精华|精华瓶|セラム|세럼/i;

test("Grok Imagine Video is a localized public page that opens Video 1.5", () => {
  assert.equal(grokImagineVideoRoute, "/grok-imagine-video");
  assert.ok(publicRouteEntries.some((entry) => entry.path === "grok-imagine-video"));
  assert.equal(grokImagineVideoCanvasModelId in VIDEO_MODEL_REGISTRY, true);
  assert.equal(grokImagineVideoProof.showsBrandMark, true);
  assert.equal(grokImagineVideoProof.duration, 6);
  assert.equal(grokImagineVideoProof.resolution, "720p");
  assert.equal(grokImagineVideoProof.modelId, grokImagineVideoCanvasModelId);
  for (const id of grokImagineVideoModelIds) {
    if (id === grokImagineVideoCanvasModelId) continue;
    assert.equal(id in VIDEO_MODEL_REGISTRY, false, id);
  }
  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath(grokImagineVideoRoute, locale);
    assert.ok(publicPrerenderPaths.includes(pathname));
    assert.deepEqual(getPublicRouteLocales(pathname), ["en", "zh-CN", "ja", "ko"]);
    const copy = getGrokImagineVideoCopy(locale);
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>\\s*${escapeRegExp(copy.h1)}\\s*</h1>`));
    assert.match(html, /Grok Imagine Video/);
    assert.notEqual(copy.h1, "Grok Imagine Video");
    assert.match(html, /berryon\.ai/);
    assert.match(html, new RegExp(escapeRegExp(copy.brandPrompt)));
    assert.match(html, new RegExp(escapeRegExp(marketingAssetUrl(grokImagineVideoProof.src))));
    assert.equal(html.includes("data.x.ai"), false);
    assert.equal(html.includes("odyssey-trailer-poster"), false);
    assert.match(html, /id="model-generator"/);
    assert.match(html, new RegExp(`>${grokImagineVideoBrandRun.duration}(?:s|秒|초)<`));
    assert.match(html, new RegExp(`>${grokImagineVideoBrandRun.resolution}<`));
    assert.match(
      html,
      new RegExp(
        `href="/app\\?intent=[^"]*grok-imagine-video-1\\.5[^"]*"[^>]*>\\s*${escapeRegExp(copy.canvasCta)}\\s*</a>`,
      ),
    );
    assert.match(
      html,
      new RegExp(`href="${escapeRegExp(getLocalizedPath("/pricing?tab=subscription", locale))}"`),
    );
    assert.equal(serumPattern.test(html), false);
    assert.equal(serumPattern.test(JSON.stringify(copy)), false);
    for (const id of grokImagineVideoModelIds) assert.match(html, new RegExp(id));
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === copy.title));
    const beforeBrand = copy.title.split("|")[0]?.trim() ?? "";
    assert.ok(
      beforeBrand.length > 0 && beforeBrand.length <= 60,
      `${beforeBrand} (${beforeBrand.length})`,
    );
    assert.match(copy.title, /Grok Imagine Video/);
    assert.match(copy.title, /\| Berryon$/);
    if (locale !== "en") assert.notEqual(copy.lede, getGrokImagineVideoCopy("en").lede);
    const modelLinks = getMainNavigation(locale)[1].groups?.flatMap((group) => group.links);
    assert.ok(modelLinks?.some((link) => link.href === grokImagineVideoRoute));
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
