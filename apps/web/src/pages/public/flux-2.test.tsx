import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { modelProfiles } from "../../../marketing/data/model-profiles";
import { modelProfileExamples } from "../../../marketing/data/model-profiles/examples";
import type { ModelProfileCopy } from "../../../marketing/data/model-profiles/types";
import { modelProfileUi } from "../../../marketing/data/model-profiles/ui";
import { MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssets, marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import * as page from "./model-introduction";

const leadIds = [
  "flux-2-night-fashion",
  "flux-2-court-line",
  "flux-2-charge-plaza",
  "flux-2-dessert-card",
] as const;

const exampleOrder = [...leadIds, "flux-2-studio", "flux-2-poster-contrast"] as const;

const leadSrc = {
  "flux-2-night-fashion": "/flux-2/night-fashion.webp",
  "flux-2-court-line": "/flux-2/court-line.webp",
  "flux-2-charge-plaza": "/flux-2/charge-plaza.webp",
  "flux-2-dessert-card": "/flux-2/dessert-card.webp",
} as const;

const headlines = {
  en: "FLUX.2 Pro AI image generator",
  "zh-CN": "FLUX.2 Pro AI 图片生成器",
  ja: "FLUX.2 Pro AI画像生成",
  ko: "FLUX.2 Pro AI 이미지 생성기",
} as const;

const slogans = [
  "Build the shot around materials, light and composition.",
  "从材质、光线和构图，搭出你想要的画面。",
  "素材、光、構図から、狙った一枚を。",
  "소재와 조명, 구도로 원하는 장면을 만드세요.",
];

const wallHeadings = MARKETING_LOCALES.flatMap((locale) => [
  modelProfileUi[locale].capabilities,
  modelProfileUi[locale].useCases,
  modelProfileUi[locale].workflow,
]);

function indexes(html: string, needle: string): number[] {
  const found: number[] = [];
  let from = 0;
  while (from < html.length) {
    const at = html.indexOf(needle, from);
    if (at < 0) break;
    found.push(at);
    from = at + needle.length;
  }
  return found;
}

test("FLUX.2 leads with four real 16:9 2K stills", () => {
  const profile = modelProfiles.find((item) => item.slug === "flux-2");
  assert.ok(profile);
  assert.equal(profile.layout, "visual");
  assert.deepEqual(profile.modelIds, ["flux-2-pro"]);
  const examples = modelProfileExamples.filter((item) => item.slug === "flux-2");
  assert.deepEqual(
    examples.map((item) => item.id),
    [...exampleOrder],
  );
  for (const example of examples.slice(0, 4)) {
    const src = leadSrc[example.id as keyof typeof leadSrc];
    assert.equal(example.kind, "image");
    assert.equal(example.modelId, "flux-2-pro");
    assert.equal(example.aspectRatio, "16:9");
    assert.equal(example.imageSize, "2K");
    assert.equal(example.src, src);
    const asset = marketingAssets[src];
    assert.ok(asset);
    assert.equal(asset.width, 2048);
    assert.equal(asset.height, 1152);
    assert.equal(asset.contentType, "image/webp");
    assert.equal(marketingAssetUrl(src), asset.url);
    assert.match(asset.url, new RegExp(`${src}$`));
    assert.match(example.prompt, /berryon\.ai/);
    for (const locale of MARKETING_LOCALES) {
      assert.match(example.observation[locale], /berryon\.ai/);
      assert.match(example.observation[locale], /FLUX\.2 Pro/);
    }
  }
  assert.equal(examples[4]?.src, "/model-profiles/flux-2-studio.webp");
  assert.equal(examples[5]?.src, "/model-profiles/flux-2-poster-contrast.webp");

  const publicDir = path.resolve(import.meta.dirname, "../../../public/flux-2");
  for (const src of Object.values(leadSrc)) {
    assert.equal(existsSync(path.join(publicDir, path.basename(src))), false, src);
  }
});

test("FLUX.2 titles use a keyword H1 instead of the slogan", () => {
  const profile = modelProfiles.find((item) => item.slug === "flux-2");
  assert.ok(profile);
  for (const locale of MARKETING_LOCALES) {
    const copy: ModelProfileCopy = profile.copy[locale];
    assert.equal(copy.h1, headlines[locale]);
    assert.equal(copy.headline, headlines[locale]);
    assert.match(copy.summary, /berryon\.ai/);
    assert.equal(copy.useCases.length, 0);
    assert.equal(copy.workflow.length, 0);
    const prose = JSON.stringify({
      h1: copy.h1,
      headline: copy.headline,
      summary: copy.summary,
      capabilities: copy.capabilities,
      limits: copy.limits,
      faqs: copy.faqs,
    });
    for (const slogan of slogans) assert.equal(prose.includes(slogan), false, slogan);
    const pathname = locale === "en" ? "/flux-2" : `/${locale}/flux-2`;
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    const title = `FLUX.2 Pro — ${headlines[locale]} | Berryon`;
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === title));
    const image = metadata.find(
      (entry) => "property" in entry && entry.property === "og:image" && "content" in entry,
    );
    assert.equal(
      image && "content" in image ? image.content : undefined,
      marketingAssetUrl(leadSrc["flux-2-night-fashion"]),
    );
  }
});

test("FLUX.2 page leads with the new stills and keeps the generator", () => {
  for (const locale of MARKETING_LOCALES) {
    const pathname = locale === "en" ? "/flux-2" : `/${locale}/flux-2`;
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>${escapeRegExp(headlines[locale])}</h1>`));
    assert.doesNotMatch(html, /<h1[^>]*>\s*FLUX\.2 Pro\s*<\/h1>/);
    for (const slogan of slogans) assert.equal(html.includes(slogan), false, `${locale} ${slogan}`);
    for (const heading of wallHeadings) {
      assert.equal(html.includes(heading), false, `${locale} ${heading}`);
    }
    assert.match(html, /data-testid="model-generator"/);
    const generatorAt = html.indexOf('data-testid="model-generator"');
    const night = indexes(html, "night-fashion.webp");
    const court = indexes(html, "court-line.webp");
    const plaza = indexes(html, "charge-plaza.webp");
    const dessert = indexes(html, "dessert-card.webp");
    const studio = indexes(html, "flux-2-studio.webp");
    const poster = indexes(html, "flux-2-poster-contrast.webp");
    assert.equal(night.length, 3, locale);
    assert.deepEqual(
      [court.length, plaza.length, dessert.length, studio.length, poster.length],
      [1, 1, 1, 1, 1],
    );
    assert.ok(night[1] < court[0], locale);
    assert.ok(court[0] < plaza[0], locale);
    assert.ok(plaza[0] < dessert[0], locale);
    assert.ok(dessert[0] < studio[0], locale);
    assert.ok(studio[0] < poster[0], locale);
    assert.ok(poster[0] < generatorAt, locale);
    assert.ok(generatorAt < night[2], locale);
    const withoutSerumNegative = html
      .replaceAll("no serum bottles", "")
      .replaceAll("no serum", "")
      .replaceAll("no%20serum%20bottles", "")
      .replaceAll("no%20serum", "")
      .replaceAll("no%2520serum%2520bottles", "")
      .replaceAll("no%2520serum", "");
    assert.equal(withoutSerumNegative.toLowerCase().includes("serum"), false, locale);
    assert.equal(withoutSerumNegative.toLowerCase().includes("botanical"), false, locale);
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
