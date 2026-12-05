import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  normalMapCopy,
  normalMapProofs,
  normalMapStudies,
} from "../../../marketing/data/locales/normal-map";
import { MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssets, marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import NormalMapGeneratorPage, { meta } from "./normal-map-generator";

function renderPage(pathname: string) {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [pathname] },
      createElement(NormalMapGeneratorPage),
    ),
  );
}

const banned = /serum|skincare|botanical|aurel|精华|精华液|护肤/i;

test("normal map page leads with four computed proofs and keeps the local tool", () => {
  const html = renderPage("/normal-map-generator");
  const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
  assert.equal((html.match(/data-testid="normal-map-proof"/g) ?? []).length, 4);
  assert.match(html, /<h1[^>]*>Normal Map Generator<\/h1>/);
  assert.ok(html.includes('id="generator"'));
  assert.ok(html.indexOf('data-testid="normal-map-proof"') < html.indexOf('id="generator"'));
  assert.match(html, /Nothing is uploaded/);
  assert.match(main, /never uploaded/);
  assert.equal(banned.test(main), false);
  assert.match(html, /href="\/seamless-texture-generator"/);
  assert.match(html, /href="\/image-tools"/);
  for (const proof of normalMapProofs) {
    assert.ok(html.includes(marketingAssetUrl(proof.src)));
    assert.ok(html.includes(marketingAssetUrl(proof.normal)));
    assert.ok(html.includes(marketingAssetUrl(proof.lit)));
    assert.ok(marketingAssets[proof.src]?.url.startsWith("https://img.berryon.ai/"));
    assert.ok(marketingAssets[proof.normal]?.url.startsWith("https://img.berryon.ai/"));
    assert.ok(marketingAssets[proof.lit]?.url.startsWith("https://img.berryon.ai/"));
  }
  for (const src of [
    normalMapStudies.strengthLow,
    normalMapStudies.strengthHigh,
    normalMapStudies.blurOff,
    normalMapStudies.blurOn,
    normalMapStudies.directxNormal,
    normalMapStudies.openglGreen,
    normalMapStudies.directxGreen,
    normalMapStudies.openglLit,
    normalMapStudies.directxLit,
  ]) {
    assert.ok(html.includes(marketingAssetUrl(src)), src);
    assert.ok(marketingAssets[src]?.url.startsWith("https://img.berryon.ai/"), src);
  }
  assert.match(html, /"@type":"FAQPage"/);
  assert.equal((html.match(/"@type":"Question"/g) ?? []).length, 5);
});

test("normal map titles target the query in every locale", () => {
  assert.equal(normalMapCopy.en.seoTitle.length <= 60, true);
  assert.match(normalMapCopy.en.seoTitle, /Normal Map Generator/);
  assert.equal(normalMapCopy.en.description.length >= 120, true);
  assert.equal(normalMapCopy.en.description.length <= 165, true);
  assert.match(normalMapCopy.en.title, /Normal Map Generator/);

  assert.match(normalMapCopy["zh-CN"].seoTitle, /法线贴图/);
  assert.equal(normalMapCopy["zh-CN"].seoTitle.length <= 32, true);
  assert.match(normalMapCopy["zh-CN"].title, /法线贴图/);
  assert.equal(normalMapCopy["zh-CN"].description.length >= 40, true);
  assert.equal(normalMapCopy["zh-CN"].description.length <= 160, true);

  for (const locale of MARKETING_LOCALES) {
    const copy = normalMapCopy[locale];
    assert.equal(copy.materials.length, 4, locale);
    assert.equal(copy.steps.length, 3, locale);
    assert.equal(copy.faqs.length, 5, locale);
    assert.equal(copy.exampleLabels.length, 4, locale);
    assert.equal(banned.test(JSON.stringify(copy)), false, locale);
    const metadata = meta({
      location: { pathname: `/${locale}/normal-map-generator` },
    } as Parameters<typeof meta>[0]);
    assert.ok(metadata?.some((entry) => "title" in entry && entry.title === copy.seoTitle));
  }

  const zhHtml = renderPage("/zh-CN/normal-map-generator");
  const zhMain = zhHtml.slice(zhHtml.indexOf("<main"), zhHtml.indexOf("</main>"));
  assert.match(zhHtml, /<h1[^>]*>法线贴图生成器<\/h1>/);
  assert.match(zhHtml, /href="\/zh-CN\/seamless-texture-generator"/);
  assert.equal(zhMain.includes(">Normal Map Generator<"), false);
  assert.equal(banned.test(zhMain), false);

  const jaHtml = renderPage("/ja/normal-map-generator");
  assert.match(jaHtml, /<h1[^>]*>ノーマルマップジェネレーター<\/h1>/);
  const koHtml = renderPage("/ko/normal-map-generator");
  assert.match(koHtml, /<h1[^>]*>노멀 맵 생성기<\/h1>/);
});
