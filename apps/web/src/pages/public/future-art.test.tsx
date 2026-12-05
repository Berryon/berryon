import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  futureArtSlug,
  futureArtStyle,
  getFutureArtPage,
  getFutureArtSections,
} from "../../../marketing/data/future-art";
import { futureArtRunnerCopy } from "../../../marketing/data/locales/future-art";
import {
  getToolPageExampleSection,
  getToolPageGallerySection,
} from "../../../marketing/data/tool-page-examples";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import FutureArtPage, { meta } from "./future-art";

test("Future Art renders its inline tool, one photo edit and two independent text-only results in every locale", () => {
  for (const locale of MARKETING_LOCALES) {
    const page = getFutureArtPage(locale);
    const pathname = getLocalizedPath(page.route, locale);
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(FutureArtPage)),
    );
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
    assert.ok(main);
    assert.ok(main.includes(`href="${getLocalizedPath("/styles", locale)}"`));
    assert.ok(main.includes('href="#marketing-tool-runner"'));
    const formCopy = futureArtRunnerCopy[locale];
    assert.ok(main.includes(formCopy.briefLabel));
    assert.ok(main.includes(formCopy.briefPlaceholder));
    assert.ok(main.includes(formCopy.optionalPhotoLabel));
    assert.equal([...main.matchAll(/<textarea\b/g)].length, 1);
    assert.equal([...main.matchAll(/<input\b[^>]*type="file"/g)].length, 1);
    for (const section of [
      "marketing-tool-runner",
      "marketing-tool-history",
      "tool-example-gallery",
      "faq-block",
      "related-tools",
    ]) {
      assert.ok(main.includes(`data-testid="${section}"`));
    }
    const gallery = main.match(/data-testid="tool-example-gallery"[\s\S]*?<\/section>/)?.[0];
    assert.ok(gallery);
    for (const image of gallery.matchAll(/<img\b[^>]*>/g)) assert.match(image[0], /object-contain/);
    const pairs = getToolPageExampleSection(futureArtSlug, locale)?.examples ?? [];
    assert.equal(pairs.length, 7);
    assert.equal(pairs[0].beforeSrc, futureArtStyle.beforeSrc);
    assert.equal(pairs[0].afterSrc, futureArtStyle.afterSrc);
    for (const [source, campaign] of [
      [futureArtStyle.watchSrc, futureArtStyle.watchCampaignSrc],
      [futureArtStyle.sunglassesSrc, futureArtStyle.sunglassesCampaignSrc],
      [futureArtStyle.chairSrc, futureArtStyle.chairCampaignSrc],
      [futureArtStyle.vaseSrc, futureArtStyle.vaseCampaignSrc],
      [futureArtStyle.lampSrc, futureArtStyle.lampCampaignSrc],
      [futureArtStyle.skateSrc, futureArtStyle.skateCampaignSrc],
    ]) {
      const match = pairs.find((item) => item.beforeSrc === source);
      assert.ok(match, source);
      assert.equal(match.afterSrc, campaign);
    }
    const finals = getToolPageGallerySection(futureArtSlug, locale)?.examples.map(
      (item) => item.src,
    );
    assert.deepEqual(finals, [futureArtStyle.posterSrc, futureArtStyle.roverSrc]);
    for (const src of [
      futureArtStyle.beforeSrc,
      futureArtStyle.afterSrc,
      futureArtStyle.watchCampaignSrc,
      futureArtStyle.chairCampaignSrc,
      ...finals,
    ]) {
      assert.ok(main.includes(`src="${marketingAssetUrl(src)}"`));
    }
    const tags = meta({ location: { pathname } } as Parameters<typeof meta>[0]);
    assert.ok(tags?.some((tag) => "title" in tag && tag.title === page.seo.title));
    const scripts = [
      ...html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g),
    ].flatMap((match) => JSON.parse(match[1]));
    assert.ok(scripts.some((s) => s["@type"] === "FAQPage"));
    assert.deepEqual(
      scripts.find((s) => s["@type"] === "HowTo").step.map((s: { text: string }) => s.text),
      getFutureArtSections(locale).steps.map((item) => item.body),
    );
  }
});
