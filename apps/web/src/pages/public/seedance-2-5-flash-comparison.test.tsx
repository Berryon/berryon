import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  getSeedanceFlashComparisonCopy,
  seedanceFlashComparisonPageLocales,
} from "../../../marketing/data/locales/seedance-2-5-flash-comparison";
import {
  seedanceFlashComparisonRoute,
  seedanceFlashComparisonTestSource,
  seedanceFlashComparisonUpdated,
} from "../../../marketing/data/seedance-2-5-flash-comparison";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { publicPrerenderPaths } from "../../../public-routes";
import { getLocalizedPublicPath, getPublicRouteLocales } from "../../lib/public-locale";
import * as page from "./seedance-2-5-flash-comparison";

test("Seedance 2.5 Flash comparison is prerendered in English and Chinese only", () => {
  assert.deepEqual(seedanceFlashComparisonPageLocales, ["en", "zh-CN"]);
  assert.equal(Number.isNaN(Date.parse(seedanceFlashComparisonUpdated)), false);

  for (const locale of seedanceFlashComparisonPageLocales) {
    const pathname = getLocalizedPath(seedanceFlashComparisonRoute, locale);
    assert.ok(publicPrerenderPaths.includes(pathname), pathname);
    assert.deepEqual(getPublicRouteLocales(pathname), ["en", "zh-CN"], pathname);
  }
});

test("comparison renders the decision, specs, prices, test and FAQ", () => {
  for (const locale of seedanceFlashComparisonPageLocales) {
    const pathname = getLocalizedPath(seedanceFlashComparisonRoute, locale);
    const copy = getSeedanceFlashComparisonCopy(locale);
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );

    assert.match(html, new RegExp(`<h1[^>]*>\\s*${escapeRegExp(copy.heading)}\\s*</h1>`));
    assert.match(html, /data-testid="seedance-flash-comparison"/);
    assert.match(html, /<main\b[^>]*\bid="main-content"[^>]*\btabindex="-1"/i);
    assert.match(html, /data-testid="seedance-flash-comparison-faq"/);
    assert.match(html, /"@type":"Article"/);
    assert.match(html, /"@type":"FAQPage"/);
    assert.match(html, /480p \/ 720p/);
    assert.match(html, /1080p/);
    assert.match(html, /\$0\.34/);
    assert.match(html, /\$2\.843/);
    assert.match(html, new RegExp(escapeRegExp(seedanceFlashComparisonTestSource)));
    assert.match(
      html,
      new RegExp(`href="${escapeRegExp(getLocalizedPublicPath("/seedance-2-5-flash", locale))}"`),
    );
    assert.match(
      html,
      new RegExp(`href="${escapeRegExp(getLocalizedPublicPath("/seedance-2-5", locale))}"`),
    );
    assert.match(
      html,
      new RegExp(`href="${escapeRegExp(getLocalizedPublicPath("/ai-video-generator", locale))}"`),
    );
    assert.equal(copy.description.length <= 160, true, copy.description);
    assert.equal(copy.title.split("|")[0].trim().length <= 60, true, copy.title);
    assert.equal(/draft_task|showAudioToggle|generated:\s*false/.test(html), false);
  }
});

test("comparison metadata points at the localized canonical", () => {
  for (const locale of seedanceFlashComparisonPageLocales) {
    const pathname = getLocalizedPath(seedanceFlashComparisonRoute, locale);
    const copy = getSeedanceFlashComparisonCopy(locale);
    const metadata = page.meta({
      location: { pathname },
    } as Parameters<typeof page.meta>[0]);
    assert.ok(metadata);
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === copy.title));
    assert.ok(
      metadata.some(
        (entry) =>
          "rel" in entry &&
          entry.rel === "canonical" &&
          entry.href === `https://berryon.ai${pathname === "/" ? "" : pathname}`,
      ),
    );
    assert.ok(
      metadata.some(
        (entry) =>
          "name" in entry &&
          entry.name === "description" &&
          "content" in entry &&
          entry.content === copy.description,
      ),
    );
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
