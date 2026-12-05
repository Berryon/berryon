import assert from "node:assert/strict";
import test from "node:test";
import { IMAGE_MODEL_REGISTRY } from "@repo/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { getLocalizedModelPages } from "../../../marketing/data";
import { seedream5LitePageCopy } from "../../../marketing/data/locales/seedream-5-lite-page";
import { seedream5LiteAssets } from "../../../marketing/data/seedream-5-lite-assets";
import { getLocalizedPath, MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import Seedream5LitePage, { meta } from "./seedream-5-lite";

const serumPattern = /serum|botanical essence|botanical-serum|精华液|精油|植物精华|セラム|세럼/i;
const retiredCopy = [
  "What to explore",
  "Where it fits",
  "A simple workflow",
  "Registry guide",
  "Before you start",
  "值得尝试的能力",
  "适合用在哪里",
  "三步开始",
  "参数指南",
  "开始前了解",
  "Turn detailed instructions into visual structure.",
  "把具体要求，组织成清楚的画面。",
  "seedream-5-lite-layout.webp",
  "seedream-5-lite-room.webp",
  "ByteDance official example",
  "官方示例",
  "referrerpolicy",
  "byteimg.com",
];

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

test("Seedream 5.0 Lite page leads with the six proofs in every locale", () => {
  const model = IMAGE_MODEL_REGISTRY["seedream-5-lite"];
  for (const locale of MARKETING_LOCALES) {
    const pathname = getLocalizedPath("/seedream-5-lite", locale);
    const page = getLocalizedModelPages(locale).find((item) => item.slug === "seedream-5-lite");
    const copy = seedream5LitePageCopy[locale];
    assert.ok(page);
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(Seedream5LitePage)),
    );
    const metadata = meta({ location: { pathname } } as Parameters<typeof meta>[0]);
    assert.ok(metadata);
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === page.seo.title));
    assert.ok(
      metadata.some(
        (entry) =>
          "name" in entry && entry.name === "description" && entry.content === page.seo.description,
      ),
    );
    assert.ok(
      metadata.some(
        (entry) =>
          "property" in entry &&
          entry.property === "og:image" &&
          String(entry.content).includes(seedream5LiteAssets.mindmap.src),
      ),
    );
    const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "";
    assert.ok(h1.includes(copy.productName), locale);
    assert.ok(h1.includes(escaped(page.title)), locale);
    const stripAt = html.indexOf('data-testid="seedream-5-lite-proof-strip"');
    const evidenceAt = html.indexOf('data-testid="seedream-5-lite-evidence"');
    assert.ok(stripAt >= 0 && evidenceAt > stripAt, locale);
    const thumbs = html.slice(stripAt, evidenceAt).match(/<img\b[^>]*>/g) ?? [];
    assert.equal(thumbs.length, 4);
    for (const thumb of thumbs) {
      const original = thumb.match(/ src="([^"]+)"/)?.[1];
      assert.ok(original);
      assert.ok(thumb.includes(`${original} 1200w"`));
      assert.match(thumb, /srcSet="[^"]+ 200w, [^"]+ 640w,/);
      assert.match(thumb, / sizes="[^"]+50vw[^"]+"/);
    }
    const firstFullImage = html.slice(evidenceAt).match(/<img\b[^>]*>/)?.[0] ?? "";
    assert.match(firstFullImage, /loading="lazy"/);
    for (const asset of Object.values(seedream5LiteAssets)) {
      assert.ok(html.includes(asset.src), `${locale} ${asset.src}`);
    }
    assert.ok(html.includes(copy.proofCaption), locale);
    assert.equal(/referrerpolicy="no-referrer"/i.test(html), false, locale);
    assert.ok(html.includes('data-testid="seedream-5-lite-edit-steps"'), locale);
    assert.ok(html.includes(`href="${getLocalizedPath("/seedream-5-pro-layerize", locale)}"`));
    assert.ok(html.includes(`href="${getLocalizedPath("/seedream-5-pro", locale)}"`));
    assert.ok(html.includes(`href="${getLocalizedPath("/seedream-4-5", locale)}"`));
    assert.ok(html.includes('href="#model-generator"'));
    assert.ok(html.includes('href="/app"'));
    assert.ok(html.includes('data-testid="marketing-style-picker"'));
    assert.ok(html.includes('data-testid="seedream-5-lite-faq"'));
    assert.ok(html.includes(model.supportedSizes[0]));
    assert.ok(html.includes(model.supportedSizes[1]));
    for (const ratio of model.supportedAspectRatios) assert.ok(html.includes(ratio), ratio);
    assert.equal(page.faqs.length <= 4, true);
    for (const faq of page.faqs) {
      assert.ok(html.includes(escaped(faq.question)), faq.question);
    }
    assert.equal(serumPattern.test(html), false, locale);
    for (const retired of retiredCopy) {
      assert.equal(html.includes(retired), false, `${locale} still shows ${retired}`);
    }
    assert.equal(html.includes('data-testid="model-introduction"'), false);
  }
});
