import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  cartoonStylePages,
  getCartoonStylePageByPathname,
} from "../../../marketing/data/cartoon-style-pages";
import { getInternalToolPrompts } from "../../../marketing/data/internal-tool-prompts";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssets } from "../../../marketing/lib/marketing-assets";
import * as claymation from "./ai-claymation-filter";
import {
  CartoonStyleGeneratorPage,
  createCartoonStyleMeta,
  getCartoonStyleToolPage,
  handle,
} from "./cartoon-style-generator";
import * as anime from "./photo-to-anime";
import PhotoToCartoonPage, {
  handle as photoToCartoonHandle,
  meta as photoToCartoonMeta,
} from "./photo-to-cartoon";
import * as comic from "./photo-to-comic";

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

test("cartoon style pages use one fixed upload flow with new before-and-after assets", () => {
  assert.equal(handle.indexable, true);
  for (const definition of cartoonStylePages) {
    const prompts = getInternalToolPrompts(definition.slug);
    assert.deepEqual(
      prompts.map((prompt) => prompt.slug),
      [definition.promptSlug],
    );
    assert.equal(prompts[0]?.prompt, "");
    assert.equal(new Set(definition.examples.flatMap((example) => Object.values(example))).size, 6);

    for (const example of definition.examples) {
      for (const src of Object.values(example)) {
        assert.ok(
          marketingAssets[src]?.bytes <= 200 * 1024,
          `${src} exceeds 200KB or is unpublished`,
        );
        assert.ok(
          src.startsWith("/cartoon-styles/") || src.startsWith("/style-collection/"),
          `${src} is not a new cartoon-style asset`,
        );
      }
    }

    for (const locale of MARKETING_LOCALES) {
      const pathname = getLocalizedPath(definition.route, locale);
      const copy = definition.copy[locale];
      const page = getCartoonStyleToolPage(definition, locale);
      assert.ok(page.relatedTools.includes("ai-age-filter"));
      assert.equal(page.relatedTools.includes("photo-to-cartoon"), false);
      const html = renderToStaticMarkup(
        createElement(
          MemoryRouter,
          { initialEntries: [pathname] },
          createElement(CartoonStyleGeneratorPage, { slug: definition.slug }),
        ),
      );

      assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
      assert.ok(html.includes(escaped(copy.title)));
      assert.ok(html.includes('data-testid="marketing-tool-runner"'));
      assert.ok(html.includes('data-testid="cartoon-style-examples"'));
      assert.equal((html.match(/data-testid="cartoon-style-example-slider"/g) ?? []).length, 3);
      assert.ok(html.includes('type="file"'));
      assert.ok(html.includes('id="my-generations"'));
      assert.ok(html.includes('data-testid="marketing-tool-history"'));
      assert.ok(!html.includes("生成极简解构拼贴"));
      assert.ok(!html.includes(`id="${definition.slug}-prompt"`));
      assert.equal(page.requiresReferenceImage, true);
      assert.deepEqual(page.promptPresetIds, [definition.promptSlug]);

      const metadata = createCartoonStyleMeta(definition.slug)({
        location: { pathname },
      } as Parameters<ReturnType<typeof createCartoonStyleMeta>>[0]);
      assert.ok(metadata?.some((item) => "title" in item && item.title === copy.seoTitle));
    }
  }
});

test("dedicated cartoon style routes keep distinct canonical metadata", () => {
  assert.equal(getCartoonStylePageByPathname("/zh-CN/photo-to-comic/")?.slug, "photo-to-comic");
  assert.equal(getCartoonStylePageByPathname("/photo-to-anime")?.slug, "photo-to-anime");
  const routes = [
    [anime, "Image to Anime | Photo to Anime | Berryon", "/photo-to-anime"],
    [comic, "AI Comic Filter | Turn Photos into Comic Art | Berryon", "/photo-to-comic"],
    [
      claymation,
      "AI Claymation Filter | Turn Photos into Clay Art | Berryon",
      "/ai-claymation-filter",
    ],
  ] as const;
  for (const [route, title, path] of routes) {
    assert.equal(route.handle.indexable, true);
    const metadata = route.meta({
      location: { pathname: path },
    } as Parameters<typeof route.meta>[0]);
    assert.ok(metadata);
    assert.ok(
      metadata.some((item) => "title" in item && item.title === title),
      path,
    );
    assert.ok(
      metadata.some(
        (item) =>
          "tagName" in item &&
          item.rel === "canonical" &&
          item.href === `https://berryon.ai${path}`,
      ),
      `${path} canonical`,
    );
    assert.equal(
      metadata.some(
        (item) => "name" in item && item.name === "robots" && item.content === "noindex,nofollow",
      ),
      false,
      `${path} stays indexable`,
    );
  }
});

test("photo to cartoon is a localized style hub instead of a preset generator", () => {
  assert.deepEqual(photoToCartoonHandle, { indexable: false, marketing: true });
  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath("/photo-to-cartoon", locale);
    const metadata = photoToCartoonMeta({
      location: { pathname },
    } as Parameters<typeof photoToCartoonMeta>[0]);
    assert.ok(
      metadata?.some(
        (item) => "title" in item && typeof item.title === "string" && item.title.length > 0,
      ),
    );
    assert.equal(metadata?.filter((item) => "title" in item).length, 1);
    assert.ok(
      metadata?.some(
        (item) => "name" in item && item.name === "robots" && item.content === "noindex,nofollow",
      ),
    );
    assert.ok(
      metadata?.some(
        (item) =>
          "tagName" in item &&
          item.rel === "canonical" &&
          item.href === `https://berryon.ai${pathname}`,
      ),
    );
    assert.equal(
      metadata?.some((item) => "tagName" in item && item.rel === "alternate"),
      false,
      `${pathname} noindex hub must omit hreflang alternates`,
    );
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [pathname] },
        createElement(PhotoToCartoonPage),
      ),
    );
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
    assert.ok(html.includes('data-testid="cartoon-style-hub"'));
    assert.ok(!html.includes('data-testid="marketing-tool-runner"'));
    for (const definition of cartoonStylePages) {
      assert.ok(html.includes(`href="${getLocalizedPath(definition.route, locale)}"`));
    }
  }
});

test("photo to anime also answers image to anime in every locale", () => {
  const phrases = {
    en: [/image to anime/i, /photo to anime/i],
    "zh-CN": [/图片转动漫/, /照片转动漫/],
    ja: [/画像をアニメに/, /写真をアニメに/],
    ko: [/이미지를 애니메이션으로/, /사진을 애니메이션으로/],
  } as const;
  for (const locale of MARKETING_LOCALES) {
    const copy = cartoonStylePages[0]?.copy[locale];
    assert.equal(cartoonStylePages[0]?.slug, "photo-to-anime");
    assert.ok(copy);
    const titleHead = copy.seoTitle.split("|")[0]?.trim() ?? "";
    assert.ok(titleHead.length > 0 && titleHead.length <= 60, `${locale} ${titleHead}`);
    assert.ok(copy.seoDescription.length <= 160, `${locale} ${copy.seoDescription.length}`);
    assert.match(copy.seoTitle, /\| Berryon$/);
    const text = [
      copy.seoTitle,
      copy.seoDescription,
      copy.title,
      copy.body,
      copy.runnerTitle,
      ...copy.faqs.flat(),
    ].join("\n");
    for (const phrase of phrases[locale]) assert.match(text, phrase);
    assert.match(copy.title, phrases[locale][0]);
  }
});
