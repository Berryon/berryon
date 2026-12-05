import assert from "node:assert/strict";
import test from "node:test";
import { VIDEO_MODEL_REGISTRY } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getMinimaxH3Copy } from "../../../marketing/data/locales/minimax-h3";
import {
  minimaxH3BrandRun,
  minimaxH3CanvasModelId,
  minimaxH3ModelIds,
  minimaxH3Proof,
  minimaxH3Route,
} from "../../../marketing/data/minimax-h3";
import { getMainNavigation } from "../../../marketing/data/navigation";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import { getPublicRouteLocales } from "../../lib/public-locale";
import * as page from "./minimax-h3";

const serumPattern = /serum|botanical|essence|植物精华|精华瓶|セラム|세럼/i;

test("MiniMax H3 is a localized public page that opens the canvas model", () => {
  assert.equal(minimaxH3Route, "/minimax-h3");
  assert.ok(publicRouteEntries.some((entry) => entry.path === "minimax-h3"));
  for (const id of minimaxH3ModelIds) {
    assert.equal(id in VIDEO_MODEL_REGISTRY, false, id);
  }
  assert.equal(minimaxH3CanvasModelId in VIDEO_MODEL_REGISTRY, true);
  assert.equal(minimaxH3Proof.showsBrandMark, true);
  assert.equal(minimaxH3Proof.duration, 6);
  assert.equal(minimaxH3Proof.resolution, "2k");
  assert.equal(minimaxH3Proof.modelId, minimaxH3CanvasModelId);
  assert.equal(
    Object.keys(VIDEO_MODEL_REGISTRY).some((id) => /hailuo|minimax-hailuo/i.test(id)),
    false,
  );

  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath(minimaxH3Route, locale);
    assert.ok(publicPrerenderPaths.includes(pathname));
    assert.deepEqual(getPublicRouteLocales(pathname), ["en", "zh-CN", "ja", "ko"]);
    const pageCopy = getMinimaxH3Copy(locale);
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>\\s*${escapeRegExp(pageCopy.h1)}\\s*</h1>`));
    assert.match(html, /MiniMax H3/);
    assert.match(html, /Hailuo-03/);
    assert.match(html, /Hailuo 3/);
    assert.notEqual(pageCopy.h1, "MiniMax H3");
    assert.match(html, /berryon\.ai/);
    assert.match(html, new RegExp(escapeRegExp(pageCopy.brandPrompt)));
    assert.match(html, new RegExp(escapeRegExp(marketingAssetUrl(minimaxH3Proof.src))));
    assert.equal(html.includes("filecdn.minimax.chat"), false);
    assert.equal(html.includes("kling-v3-pro"), false);
    assert.match(html, /id="model-generator"/);
    assert.match(html, new RegExp(`>${minimaxH3BrandRun.duration}(?:s|秒|초)<`));
    assert.match(html, new RegExp(`>${minimaxH3BrandRun.resolution}<`));
    assert.match(
      html,
      new RegExp(
        `href="/app\\?intent=[^"]*minimax-h3[^"]*"[^>]*>\\s*${escapeRegExp(pageCopy.canvasCta)}\\s*</a>`,
      ),
    );
    assert.match(
      html,
      new RegExp(`href="${escapeRegExp(getLocalizedPath("/pricing?tab=subscription", locale))}"`),
    );
    for (const id of minimaxH3ModelIds) assert.match(html, new RegExp(escapeRegExp(id)));
    assert.match(html, new RegExp(escapeRegExp(minimaxH3Proof.modelId)));
    assert.equal(serumPattern.test(html), false);
    assert.equal(serumPattern.test(JSON.stringify(pageCopy)), false);
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === pageCopy.title));
    const beforeBrand = pageCopy.title.split("|")[0]?.trim() ?? "";
    assert.ok(
      beforeBrand.length > 0 && beforeBrand.length <= 60,
      `${beforeBrand} (${beforeBrand.length})`,
    );
    assert.match(pageCopy.title, /MiniMax H3/);
    assert.match(pageCopy.title, /\| Berryon$/);
    if (locale !== "en") assert.notEqual(pageCopy.lede, getMinimaxH3Copy("en").lede);
    const modelLinks = getMainNavigation(locale)[1].groups?.flatMap((group) => group.links);
    assert.ok(modelLinks?.some((link) => link.href === minimaxH3Route));
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
