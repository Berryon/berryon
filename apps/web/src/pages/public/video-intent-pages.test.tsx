import assert from "node:assert/strict";
import test from "node:test";
import { SIGNUP_BONUS_CREDITS, VIDEO_MODEL_REGISTRY } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getVideoIntentCopy } from "../../../marketing/data/locales/video-intent-pages";
import { getMainNavigation } from "../../../marketing/data/navigation";
import {
  type VideoIntentPageId,
  videoIntentOpeningQuote,
  videoIntentPageLocales,
  videoIntentPages,
  videoIntentSampleQuote,
} from "../../../marketing/data/video-intent-pages";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import { getPublicRouteLocales } from "../../lib/public-locale";
import * as filmPage from "./ai-film-generator";
import * as trailerPage from "./ai-movie-trailer-generator";
import * as generatorPage from "./ai-video-generator";

const serumPattern = /serum|botanical|essence|植物精华|精华瓶|セラム|세럼/i;

const pages = {
  generator: generatorPage,
  film: filmPage,
  trailer: trailerPage,
} as const;

test("video intent pages stay distinct, bilingual, and wired to live models", () => {
  const sources = videoIntentPages.flatMap((page) => page.clips.map((clip) => clip.src));
  assert.equal(new Set(sources).size, sources.length);

  // Sample quotes stay pinned so the generator copy can state whether the signup grant covers them.
  const expectedSampleQuotes: Record<string, number> = {
    "/ai-film-generator": 90,
    "/ai-movie-trailer-generator": 90,
    "/ai-video-generator": 540,
  };

  for (const pageData of videoIntentPages) {
    assert.equal(pageData.clips.filter((clip) => clip.showsBrand).length, 1, pageData.route);
    assert.equal(
      videoIntentSampleQuote(pageData),
      expectedSampleQuotes[pageData.route],
      pageData.route,
    );
    if (pageData.formDefault) {
      assert.equal(pageData.formDefault.modelId, "seedance-v1.5-pro");
      assert.equal(pageData.formDefault.duration, 4);
      assert.equal(pageData.formDefault.resolution, undefined);
      assert.equal(videoIntentOpeningQuote(pageData), 28);
      assert.ok(pageData.modelIds.includes("seedance-2.5"));
    } else {
      assert.equal(pageData.clips[0]?.modelId, "kling-v3-pro");
      assert.equal(pageData.clips[0]?.duration, 6);
    }
    for (const modelId of pageData.modelIds) {
      assert.equal(modelId in VIDEO_MODEL_REGISTRY, true, modelId);
    }
    for (const clip of pageData.clips) {
      assert.ok(pageData.modelIds.includes(clip.modelId), `${pageData.route} ${clip.id}`);
      assert.equal(serumPattern.test(clip.prompt), false, clip.id);
    }
  }

  const registered = new Set(publicRouteEntries.map(({ path }) => `/${path}`));
  for (const locale of videoIntentPageLocales) {
    for (const pageData of videoIntentPages) {
      const pathname = getLocalizedPath(pageData.route, locale);
      assert.ok(publicPrerenderPaths.includes(pathname), pathname);
      assert.deepEqual(getPublicRouteLocales(pathname), ["en", "zh-CN"]);
      const copy = getVideoIntentCopy(pageData.id, locale);
      const page = pages[pageData.id];
      const html = renderToStaticMarkup(
        createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
      );
      assert.match(html, new RegExp(`<h1[^>]*>\\s*${escapeRegExp(copy.h1)}\\s*</h1>`));
      assert.match(html, /id="model-generator"/);
      assert.match(html, new RegExp(`id="${pageData.slug}-model"`));
      assert.match(html, new RegExp(`>${videoIntentOpeningQuote(pageData)}<`));
      if (pageData.formDefault) {
        assert.match(
          html,
          new RegExp(`>${escapeRegExp(VIDEO_MODEL_REGISTRY[pageData.formDefault.modelId].name)}<`),
        );
        assert.match(html, /<strong>28<\/strong>/);
      }
      assert.match(html, new RegExp(String(SIGNUP_BONUS_CREDITS)));
      assert.equal(serumPattern.test(html), false, pathname);
      assert.equal(serumPattern.test(JSON.stringify(copy)), false, `${pageData.id} ${locale}`);
      assert.ok(pageData.modelIds.length > 0, pageData.route);
      for (const clip of pageData.clips) {
        assert.match(html, new RegExp(escapeRegExp(clip.src.split("/").pop() ?? clip.src)));
        assert.ok(copy.clips[clip.id], `${pageData.id} ${clip.id}`);
      }
      const galleryAt = html.indexOf(`data-testid="${pageData.slug}-gallery"`);
      const generatorAt = html.indexOf('id="model-generator"');
      const galleryHtml = html.slice(galleryAt, generatorAt);
      assert.equal((galleryHtml.match(/<video\b/g) ?? []).length, pageData.clips.length);
      for (const [, destination] of copy.related) {
        assert.ok(registered.has(destination), destination);
        assert.match(
          html,
          new RegExp(`href="${escapeRegExp(getLocalizedPath(destination, locale))}"`),
        );
      }
      const metadata =
        page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
      assert.ok(metadata.some((entry) => "title" in entry && entry.title === copy.title));
      assert.ok(
        metadata.some(
          (entry) =>
            "rel" in entry &&
            entry.rel === "canonical" &&
            entry.href === `https://berryon.ai${pathname === "/" ? "" : pathname}`,
        ),
      );
      assert.equal(
        metadata.some(
          (entry) => "hrefLang" in entry && ["ja", "ko"].includes(String(entry.hrefLang)),
        ),
        false,
      );
      const beforeBrand = copy.title.split("|")[0]?.trim() ?? "";
      assert.ok(
        beforeBrand.length > 0 && beforeBrand.length <= 60,
        `${beforeBrand} (${beforeBrand.length})`,
      );
      const modelLinks = getMainNavigation(locale)[1].groups?.flatMap((group) => group.links);
      assert.ok(modelLinks?.some((link) => link.href === pageData.route));
    }
    if (locale !== "en") {
      for (const id of Object.keys(pages) as VideoIntentPageId[]) {
        assert.notEqual(getVideoIntentCopy(id, locale).lede, getVideoIntentCopy(id, "en").lede);
      }
    }
  }

  for (const locale of ["ja", "ko"] as const) {
    for (const pageData of videoIntentPages) {
      assert.equal(publicPrerenderPaths.includes(`/${locale}${pageData.route}`), false);
    }
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
