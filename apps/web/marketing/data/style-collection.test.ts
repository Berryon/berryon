import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { publicPrerenderPaths } from "../../public-routes";
import { getLocalizedPath, MARKETING_LOCALES } from "../lib/i18n";
import { marketingAssets } from "../lib/marketing-assets";
import { getMarketingRoutePaths } from "../lib/marketing-routes";
import { createFaqJsonLd } from "../lib/page-meta";
import { isFixedStyleMarketingTool } from "./internal-tool-prompts";
import { styleCollection, styleCollectionCopy } from "./style-collection";
import { toolPages } from "./tools";

const publicRoot = path.join(import.meta.dirname, "../../public");

test("shared styles have localized destinations and distinct, lightweight source/result assets", () => {
  const hashes = new Set<string>();
  for (const locale of MARKETING_LOCALES) {
    assert.ok(publicPrerenderPaths.includes(getLocalizedPath("/styles", locale)));
    assert.ok(styleCollectionCopy[locale].action);
    for (const style of styleCollection) {
      assert.ok(publicPrerenderPaths.includes(getLocalizedPath(style.route, locale)));
      assert.ok(style.copy[locale].every(Boolean));
    }
  }
  assert.ok(getMarketingRoutePaths().includes("/styles"));
  for (const page of toolPages.filter((page) => isFixedStyleMarketingTool(page.slug))) {
    assert.ok(
      styleCollection.some((style) => style.route === page.route),
      `${page.slug}: missing collection entry`,
    );
  }
  for (const style of styleCollection) {
    for (const src of [style.beforeSrc, style.afterSrc]) {
      const asset = marketingAssets[src];
      if (asset) {
        assert.ok(asset.bytes < 200 * 1024, `${src}: exceeds 200KB`);
        assert.ok(!hashes.has(asset.sha256), `${src}: duplicate artwork`);
        hashes.add(asset.sha256);
        continue;
      }
      const local = path.join(publicRoot, src.replace(/^\//, ""));
      assert.ok(existsSync(local), `${src}: unpublished artwork`);
      assert.ok(statSync(local).size < 200 * 1024, `${src}: exceeds 200KB`);
      const hash = createHash("sha256").update(readFileSync(local)).digest("hex");
      assert.ok(!hashes.has(hash), `${src}: duplicate artwork`);
      hashes.add(hash);
    }
  }
});

test("style hub copy names AI style transfer without a reference-image NST claim", () => {
  for (const locale of MARKETING_LOCALES) {
    const copy = styleCollectionCopy[locale];
    const bundle = [
      copy.seoTitle,
      copy.title,
      copy.description,
      copy.lead,
      copy.faqTitle,
      ...copy.faqs.flatMap((faq) => [faq.question, faq.answer]),
    ].join("\n");
    assert.ok(
      copy.seoTitle.length <= 60,
      `${locale} title ${copy.seoTitle.length}: ${copy.seoTitle}`,
    );
    assert.ok(
      copy.description.length <= 160,
      `${locale} description ${copy.description.length}: ${copy.description}`,
    );
    const aboveTheFold = [copy.seoTitle, copy.title, copy.lead, copy.description].join("\n");
    assert.equal(copy.faqs.length, 5, locale);
    if (locale === "en") {
      assert.match(aboveTheFold, /ai style transfer/i);
      assert.match(aboveTheFold, /style transfer ai/i);
      assert.match(bundle, /ai style transfer/i);
      assert.match(bundle, /style transfer ai/i);
    } else {
      assert.doesNotMatch(copy.lead, /style transfer ai/i);
    }
    assert.match(bundle, /100/);
    assert.doesNotMatch(bundle, /serum|botanical/i);
    const jsonLd = createFaqJsonLd(copy.faqs);
    assert.equal(jsonLd["@type"], "FAQPage");
    assert.equal(Array.isArray(jsonLd.mainEntity) ? jsonLd.mainEntity.length : 0, copy.faqs.length);
  }

  const faqText = styleCollectionCopy.en.faqs
    .map((faq) => `${faq.question}\n${faq.answer}`)
    .join("\n");
  assert.match(styleCollectionCopy.en.seoTitle, /AI Style Transfer/);
  assert.match(styleCollectionCopy.en.seoTitle, /Style Transfer AI/);
  assert.match(faqText, /AI image style transfer/);
  assert.match(faqText, /Photo style transfer/);
  assert.match(faqText, /does not do video style transfer/);
  assert.match(faqText, /ASCII art and pixel dithering/);
  assert.match(faqText, /100 permanent credits/);
  assert.match(faqText, /Daily credit rewards are off/);
  assert.match(faqText, /not one generator for every look/);
});
