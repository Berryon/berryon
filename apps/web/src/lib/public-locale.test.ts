import assert from "node:assert/strict";
import test from "node:test";
import { newModelPageSlugs } from "../../marketing/data/model-routes";
import { getLocalizedPath } from "../../marketing/lib/i18n";
import { publicPrerenderPaths } from "../../public-routes";
import {
  createPublicLocaleLinks,
  getDocumentLanguage,
  getLocalizedPublicPath,
  getPublicRouteLocales,
} from "./public-locale";

test("document language follows public route locales without leaking the app preference", () => {
  assert.equal(getDocumentLanguage("/", "zh-CN"), "en");
  assert.equal(getDocumentLanguage("/ja/nano-banana-2", "zh-CN"), "ja");
  assert.equal(getDocumentLanguage("/zh-CN/guides/canvas", "en"), "zh-CN");
  assert.equal(getDocumentLanguage("/app", "zh-CN"), "zh-CN");
});

test("legacy English-only tool variants declare their real content language and canonical", () => {
  for (const locale of ["zh-CN", "ja", "ko"] as const) {
    const path = `/${locale}/batch-image-cropper`;
    assert.equal(getDocumentLanguage(path, locale), "en");
    assert.deepEqual(getPublicRouteLocales(path), ["en"]);
    assert.equal(getLocalizedPublicPath("/batch-image-cropper", locale), "/batch-image-cropper");
    assert.deepEqual(createPublicLocaleLinks("/batch-image-cropper", path), [
      { tagName: "link", rel: "canonical", href: "https://berryon.ai/batch-image-cropper" },
      {
        tagName: "link",
        rel: "alternate",
        hrefLang: "en",
        href: "https://berryon.ai/batch-image-cropper",
      },
      {
        tagName: "link",
        rel: "alternate",
        hrefLang: "x-default",
        href: "https://berryon.ai/batch-image-cropper",
      },
    ]);
    assert.ok(publicPrerenderPaths.includes(path), "Existing URLs remain usable");
  }
});

test("language switch options always point to a registered public route", () => {
  for (const path of publicPrerenderPaths) {
    for (const locale of getPublicRouteLocales(path)) {
      const target = getLocalizedPath(path, locale);
      assert.ok(publicPrerenderPaths.includes(target), `${path} -> ${target}`);
    }
  }
  assert.deepEqual(getPublicRouteLocales("/guides/canvas"), ["en", "zh-CN"]);
  assert.deepEqual(getPublicRouteLocales("/zh-CN/gpt-image-2-vs-nano-banana-2"), ["en", "zh-CN"]);
  assert.deepEqual(getPublicRouteLocales("/ja/image-tools"), ["en", "zh-CN", "ja", "ko"]);
  assert.deepEqual(getPublicRouteLocales("/login"), []);
});

test("the English skincare case has one prerendered route and no invented translations", () => {
  const path = "/guides/skincare-packaging-design";
  assert.ok(publicPrerenderPaths.includes(path));
  assert.deepEqual(getPublicRouteLocales(path), ["en"]);
  assert.equal(getDocumentLanguage(path, "zh-CN"), "en");
  assert.deepEqual(createPublicLocaleLinks(path, path, ["en"]), [
    { tagName: "link", rel: "canonical", href: `https://berryon.ai${path}` },
    { tagName: "link", rel: "alternate", hrefLang: "en", href: `https://berryon.ai${path}` },
    {
      tagName: "link",
      rel: "alternate",
      hrefLang: "x-default",
      href: `https://berryon.ai${path}`,
    },
  ]);
  for (const locale of ["zh-CN", "ja", "ko"] as const) {
    assert.equal(getLocalizedPublicPath(path, locale), path);
    assert.ok(!publicPrerenderPaths.includes(`/${locale}${path}`));
  }
});

test("GPT Image 2.5 and sketch pages keep localized navigation and language switching", () => {
  for (const path of ["/gpt-image-2-5", "/sketch-to-image"]) {
    assert.deepEqual(getPublicRouteLocales(path), ["en", "zh-CN", "ja", "ko"]);
    assert.equal(getDocumentLanguage(path, "zh-CN"), "en");
    for (const locale of ["zh-CN", "ja", "ko"] as const) {
      const localized = getLocalizedPublicPath(path, locale);
      assert.equal(localized, `/${locale}${path}`);
      assert.ok(publicPrerenderPaths.includes(localized));
    }
  }
});

test("every model introduction has localized links, including query and fragment suffixes", () => {
  for (const slug of newModelPageSlugs) {
    assert.deepEqual(getPublicRouteLocales(`/${slug}`), ["en", "zh-CN", "ja", "ko"]);
    assert.equal(getDocumentLanguage(`/${slug}`, "zh-CN"), "en");
    for (const locale of ["zh-CN", "ja", "ko"] as const) {
      const target = getLocalizedPublicPath(`/${slug}`, locale);
      assert.equal(target, `/${locale}/${slug}`);
      assert.ok(publicPrerenderPaths.includes(target));
      assert.equal(
        getLocalizedPublicPath(`/${slug}?ref=footer#examples`, locale),
        `${target}?ref=footer#examples`,
      );
    }
  }
  assert.equal(
    getLocalizedPublicPath("/pricing?tab=subscription", "ja"),
    "/ja/pricing?tab=subscription",
  );
  assert.equal(getLocalizedPublicPath("/app?intent=test", "ja"), "/app?intent=test");
});
