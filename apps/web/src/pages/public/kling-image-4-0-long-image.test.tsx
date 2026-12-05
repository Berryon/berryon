import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MODEL_REGISTRY, quoteImageCredits } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  klingLongImageExamples,
  klingLongImageModelId,
  klingLongImageRoute,
  klingLongImageSources,
} from "../../../marketing/data/kling-image-4-0-long-image";
import { getKlingLongImageCopy } from "../../../marketing/data/locales/kling-image-4-0-long-image";
import { getMainNavigation } from "../../../marketing/data/navigation";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import { getPublicRouteLocales } from "../../lib/public-locale";
import * as page from "./kling-image-4-0-long-image";

const serumPattern = /serum|botanical|essence|植物精华|精华瓶/i;

test("Kling Image 4.0 Long Image is a localized generator page and leaves Kling 4.0 video alone", () => {
  assert.equal(klingLongImageRoute, "/kling-image-4-0-long-image");
  assert.equal(IMAGE_MODEL_REGISTRY[klingLongImageModelId].longImage, true);
  assert.deepEqual(getPublicRouteLocales(klingLongImageRoute), ["en", "zh-CN"]);
  assert.ok(publicRouteEntries.some((entry) => entry.path === "kling-image-4-0-long-image"));
  assert.ok(publicRouteEntries.some((entry) => entry.path === "kling-4-0"));
  assert.ok(publicPrerenderPaths.includes(klingLongImageRoute));
  assert.ok(publicPrerenderPaths.includes(`/zh-CN${klingLongImageRoute}`));
  assert.equal(publicPrerenderPaths.includes(`/ja${klingLongImageRoute}`), false);
  assert.equal(publicPrerenderPaths.includes(`/ko${klingLongImageRoute}`), false);

  for (const locale of ["en", "zh-CN"] as const) {
    const pathname = getLocalizedPath(klingLongImageRoute, locale);
    const pageCopy = getKlingLongImageCopy(locale);
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>[\\s\\S]*${escapeRegExp(pageCopy.h1)}[\\s\\S]*</h1>`));
    assert.match(html, /kling-v4-long-image/);
    assert.match(html, /id="model-generator"/);
    assert.match(html, new RegExp(escapeRegExp(klingLongImageExamples.pot.src)));
    assert.match(html, new RegExp(escapeRegExp(klingLongImageExamples.ceramic.src)));
    assert.match(html, new RegExp(escapeRegExp(klingLongImageExamples.potReference.src)));
    for (const source of klingLongImageSources) {
      assert.match(html, new RegExp(escapeRegExp(source.href)));
    }
    assert.match(html, /href="\/kling-4-0"|href="\/zh-CN\/kling-4-0"/);
    assert.equal(html.includes("text/html"), false);
    assert.equal(serumPattern.test(html), false);
    assert.equal(serumPattern.test(JSON.stringify(pageCopy)), false);
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === pageCopy.title));
    assert.ok(
      metadata.some(
        (entry) =>
          "name" in entry && entry.name === "description" && entry.content === pageCopy.description,
      ),
    );
    const canonical = metadata.find((entry) => "rel" in entry && entry.rel === "canonical");
    assert.equal(
      canonical && "href" in canonical ? canonical.href : "",
      `https://berryon.ai${pathname}`,
    );
    if (locale === "en") {
      const beforeBrand = pageCopy.title.split("|")[0]?.trim() ?? "";
      assert.ok(beforeBrand.length > 0 && beforeBrand.length <= 60);
      assert.match(pageCopy.title, /Kling Image 4\.0 Long Image/);
      assert.match(pageCopy.h1, /product page|webpage/i);
    } else {
      assert.match(pageCopy.title, /可灵图像 4\.0 长图/);
      assert.match(pageCopy.h1, /商品详情/);
      assert.notEqual(pageCopy.lede, getKlingLongImageCopy("en").lede);
    }
    const quoted = quoteImageCredits({
      imageSize: "1K",
      longImage: { length: "short", skill: "ecommerce" },
      modelId: klingLongImageModelId,
      numberOfImages: 1,
      referenceImageCount: 1,
    }).finalCredits;
    assert.match(html, new RegExp(`>${quoted}<`));
    const links = getMainNavigation(locale)[1].groups?.flatMap((group) => group.links);
    assert.ok(links?.some((link) => link.href === klingLongImageRoute));
    assert.ok(links?.some((link) => link.href === "/kling-4-0"));
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
