import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { buildMarketingToolImageBody } from "@/lib/marketing-tool-client";
import { getToolPageStandardSections } from "../../../marketing/data";
import { getDesignStyleTryExampleLabel } from "../../../marketing/data/design-style-tools";
import {
  getInternalToolPrompts,
  isFixedStyleMarketingTool,
} from "../../../marketing/data/internal-tool-prompts";
import { retroPosterCopy } from "../../../marketing/data/locales/retro-geometric-poster";
import {
  getRetroPosterExamples,
  getRetroPosterPage,
  retroPosterSlug,
  retroPosterStyle,
} from "../../../marketing/data/retro-geometric-poster";
import { styleCollection } from "../../../marketing/data/style-collection";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { getPromptAspectRatio } from "../../../marketing/lib/marketing-tools-api";
import { publicPrerenderPaths } from "../../../public-routes";
import RetroGeometricPosterPage, { meta } from "./retro-geometric-poster-maker";

test("each localized retro poster route shows the full poster, original, sample action and fixed photo preset", () => {
  for (const locale of MARKETING_LOCALES) {
    const page = getRetroPosterPage(locale);
    const pathname = getLocalizedPath(page.route, locale);
    assert.ok(publicPrerenderPaths.includes(pathname));
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [pathname] },
        createElement(RetroGeometricPosterPage),
      ),
    );
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
    assert.ok(main);
    assert.ok(main.includes(`href="${getLocalizedPath("/styles", locale)}"`));
    assert.ok(main.includes(getDesignStyleTryExampleLabel(locale)));
    assert.equal([...main.matchAll(/<input\b[^>]*type="file"/g)].length, 1);
    assert.doesNotMatch(main, /<textarea\b/);
    assert.ok(main.includes('data-result-aspect-ratio="3 / 4"'));
    const section = getRetroPosterExamples(locale);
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
        assert.ok(img);
        assert.ok(img.includes(`alt="${alt}"`));
        assert.match(img, /object-contain/);
      }
    }
    const tags = meta({ location: { pathname } } as Parameters<typeof meta>[0]);
    assert.ok(tags?.some((tag) => "title" in tag && tag.title === page.seo.title));
    const standardSections = getToolPageStandardSections(page.slug, locale);
    assert.equal(standardSections.useCases.length, 3);
    assert.equal(standardSections.limits.length, 3);
    assert.equal(standardSections.steps.length, 3);
    for (const item of [...standardSections.useCases, ...standardSections.limits]) {
      assert.ok(main.includes(item.title), item.title);
      assert.ok(main.includes(item.body), item.title);
    }
    const schemas = [
      ...html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g),
    ].flatMap((match) => JSON.parse(match[1]));
    assert.equal(
      schemas.find((item) => item["@type"] === "FAQPage")?.mainEntity.length,
      page.faqs.length,
    );
    assert.deepEqual(
      schemas.find((item) => item["@type"] === "HowTo")?.step.map((s: { text: string }) => s.text),
      retroPosterCopy[locale].steps.map(([, body]) => body),
    );
    assert.ok(page.requiresReferenceImage);
    assert.ok(isFixedStyleMarketingTool(retroPosterSlug));
    const [preset] = getInternalToolPrompts(page.slug, locale);
    assert.deepEqual(page.promptPresetIds, [preset.slug]);
    assert.equal(preset.prompt, "");
    const aspectRatio = getPromptAspectRatio(preset);
    assert.equal(aspectRatio, "3:4");
    const body = buildMarketingToolImageBody({
      toolSlug: page.slug,
      promptSlug: preset.slug,
      model: "gpt-image-2.6-flare",
      aspectRatio,
      referenceImageUrl: "https://example.test/upload.webp",
    });
    assert.deepEqual(body.referenceImages, ["https://example.test/upload.webp"]);
    assert.equal(body.promptSlug, "retro-geometric-poster");
    assert.equal(body.aspectRatio, "3:4");
  }
});

test("the style collection card credits its photograph and marks the photo requirement", () => {
  const entry = styleCollection.find((style) => style.route === retroPosterStyle.route);
  assert.ok(entry);
  assert.equal(entry.requiresPhoto, true);
  assert.equal("photographer" in entry ? entry.photographer : undefined, "Florian Haun");
  assert.match("sourceUrl" in entry ? entry.sourceUrl : "", /^https:\/\/unsplash\.com\/photos\//);
  assert.equal(entry.afterSrc, "/retro-geometric/balloon-poster.webp");
});
