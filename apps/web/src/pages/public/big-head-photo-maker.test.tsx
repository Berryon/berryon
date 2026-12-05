import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { buildMarketingToolImageBody } from "@/lib/marketing-tool-client";
import {
  bigHeadPhotoSlug,
  bigHeadPhotoStyle,
  getBigHeadPhotoExamples,
  getBigHeadPhotoPage,
} from "../../../marketing/data/big-head-photo";
import {
  getInternalToolPrompts,
  isFixedStyleMarketingTool,
} from "../../../marketing/data/internal-tool-prompts";
import { bigHeadPhotoCopy } from "../../../marketing/data/locales/big-head-photo";
import { styleCollection } from "../../../marketing/data/style-collection";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { getPromptAspectRatio } from "../../../marketing/lib/marketing-tools-api";
import { publicPrerenderPaths } from "../../../public-routes";
import BigHeadPhotoMakerPage, { meta } from "./big-head-photo-maker";

test("each localized big head page shows the pair, upload, auto aspect and fixed preset", () => {
  for (const locale of MARKETING_LOCALES) {
    const page = getBigHeadPhotoPage(locale);
    const pathname = getLocalizedPath(page.route, locale);
    assert.ok(publicPrerenderPaths.includes(pathname));
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [pathname] },
        createElement(BigHeadPhotoMakerPage),
      ),
    );
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
    assert.ok(main);
    assert.equal([...main.matchAll(/<input\b[^>]*type="file"/g)].length, 1);
    assert.doesNotMatch(main, /<textarea\b/);
    assert.ok(main.includes(`href="${getLocalizedPath("/styles", locale)}"`));

    const section = getBigHeadPhotoExamples(locale);
    assert.equal(section.examples.length, 8);
    const gallery = main.match(/data-testid="tool-example-sections"[\s\S]*?<\/section>/)?.[0];
    assert.ok(gallery);
    for (const item of section.examples) {
      for (const [src, alt] of [
        [item.beforeSrc, item.beforeAlt],
        [item.afterSrc, item.afterAlt],
      ]) {
        const img = [...gallery.matchAll(/<img\b[^>]*>/g)].find(([tag]) =>
          tag.includes(`src="${marketingAssetUrl(src)}"`),
        )?.[0];
        assert.ok(img, src);
        assert.ok(img.includes(`alt="${alt}"`));
      }
    }

    const tags = meta({ location: { pathname } } as Parameters<typeof meta>[0]);
    assert.ok(tags?.some((tag) => "title" in tag && tag.title === page.seo.title));

    const schemas = [
      ...html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g),
    ].flatMap((match) => JSON.parse(match[1]));
    assert.equal(
      schemas.find((item) => item["@type"] === "FAQPage")?.mainEntity.length,
      page.faqs.length,
    );
    assert.equal(schemas.find((item) => item["@type"] === "HowTo")?.step.length, 3);

    assert.ok(page.requiresReferenceImage);
    assert.equal(page.heroMode, "reference-redraw");
    assert.ok(isFixedStyleMarketingTool(bigHeadPhotoSlug));

    const [preset] = getInternalToolPrompts(page.slug, locale);
    assert.deepEqual(page.promptPresetIds, [preset.slug]);
    assert.equal(preset.prompt, "");
    assert.equal(getPromptAspectRatio(preset), "auto");
    assert.equal(preset.recommendedModel, "gpt-image-2.6-flare");

    const body = buildMarketingToolImageBody({
      toolSlug: page.slug,
      promptSlug: preset.slug,
      model: "gpt-image-2.6-flare",
      aspectRatio: "auto",
      referenceImageUrl: "https://example.test/upload.webp",
    });
    assert.deepEqual(body.referenceImages, ["https://example.test/upload.webp"]);
    assert.equal(body.promptSlug, "big-head-small-body");
  }
});

test("the style collection card credits its photograph and marks the photo requirement", () => {
  const entry = styleCollection.find((style) => style.route === bigHeadPhotoStyle.route);
  assert.ok(entry);
  assert.equal(entry.requiresPhoto, true);
  assert.equal("photographer" in entry ? entry.photographer : undefined, "Crosby Hinze");
  assert.match("sourceUrl" in entry ? entry.sourceUrl : "", /^https:\/\/unsplash\.com\/photos\//);
  assert.equal(entry.afterSrc, "/big-head/friends-result.webp");
});

test("the localized copy reads as a real photo, not a cartoon", () => {
  for (const locale of MARKETING_LOCALES) {
    const copy = bigHeadPhotoCopy[locale];
    assert.ok(copy.intro.length > 40);
    assert.ok(copy.faqs.length >= 4);
    assert.equal(copy.limits.length, 3);
    assert.equal(copy.useCases.length, 3);
    assert.equal(copy.steps.length, 3);
  }
});
