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
  "flux-3-gallery-sign",
  "flux-3-stone-coat",
  "flux-3-rain-court",
  "flux-3-woven-chair",
] as const;

const exampleOrder = [...leadIds, "flux-3-material-still-life"] as const;

const leadSrc = {
  "flux-3-gallery-sign": "/flux-3/gallery-sign.webp",
  "flux-3-stone-coat": "/flux-3/stone-coat.webp",
  "flux-3-rain-court": "/flux-3/rain-court.webp",
  "flux-3-woven-chair": "/flux-3/woven-chair.webp",
} as const;

const leadSize = {
  "flux-3-gallery-sign": { width: 1360, height: 768, aspectRatio: "16:9" },
  "flux-3-stone-coat": { width: 1360, height: 768, aspectRatio: "16:9" },
  "flux-3-rain-court": { width: 768, height: 1360, aspectRatio: "9:16" },
  "flux-3-woven-chair": { width: 1360, height: 768, aspectRatio: "16:9" },
} as const;

const headlines = {
  en: "FLUX.3 Image AI image generator",
  "zh-CN": "FLUX.3 Image AI 图片生成器",
  ja: "FLUX.3 Image AI画像生成",
  ko: "FLUX.3 Image AI 이미지 생성기",
} as const;

const slogans = [
  "Shape a product scene with light and layout.",
  "用光线和版式，搭出产品场景。",
  "光とレイアウトで、商品シーンを形に。",
  "빛과 레이아웃으로 제품 장면을 구성하세요.",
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

test("FLUX.3 leads with four real 1K campaign stills", () => {
  const profile = modelProfiles.find((item) => item.slug === "flux-3");
  assert.ok(profile);
  assert.equal(profile.layout, "visual");
  assert.deepEqual(profile.modelIds, ["flux-3-image"]);
  const examples = modelProfileExamples.filter((item) => item.slug === "flux-3");
  assert.deepEqual(
    examples.map((item) => item.id),
    [...exampleOrder],
  );
  const branded = examples.slice(0, 4).filter((example) => example.prompt.includes("berryon.ai"));
  assert.deepEqual(
    branded.map((example) => example.id),
    ["flux-3-gallery-sign"],
  );
  for (const example of examples.slice(0, 4)) {
    const src = leadSrc[example.id as keyof typeof leadSrc];
    const size = leadSize[example.id as keyof typeof leadSize];
    assert.equal(example.kind, "image");
    assert.equal(example.modelId, "flux-3-image");
    assert.equal(example.aspectRatio, size.aspectRatio);
    assert.equal(example.imageSize, "1K");
    assert.equal(example.src, src);
    const asset = marketingAssets[src];
    assert.ok(asset);
    assert.equal(asset.width, size.width);
    assert.equal(asset.height, size.height);
    assert.equal(asset.contentType, "image/webp");
    assert.equal(marketingAssetUrl(src), asset.url);
    assert.match(asset.url, new RegExp(`${src}$`));
    for (const locale of MARKETING_LOCALES) {
      assert.match(example.observation[locale], /FLUX\.3 Image/);
      if (example.id === "flux-3-gallery-sign") {
        assert.match(example.observation[locale], /berryon\.ai/);
      } else {
        assert.doesNotMatch(example.observation[locale], /berryon\.ai/);
      }
    }
  }
  assert.equal(examples[4]?.src, "/model-profiles/flux-3-material-still-life.webp");

  const publicDir = path.resolve(import.meta.dirname, "../../../public/flux-3");
  for (const src of Object.values(leadSrc)) {
    assert.equal(existsSync(path.join(publicDir, path.basename(src))), false, src);
  }
});

test("FLUX.3 titles keep a searchable FLUX.3 H1", () => {
  const profile = modelProfiles.find((item) => item.slug === "flux-3");
  assert.ok(profile);
  for (const locale of MARKETING_LOCALES) {
    const copy: ModelProfileCopy = profile.copy[locale];
    assert.equal(copy.h1, headlines[locale]);
    assert.equal(copy.headline, headlines[locale]);
    assert.match(copy.h1 ?? "", /FLUX\.3/);
    assert.match(copy.summary, /berryon\.ai/);
    assert.match(copy.summary, /1K/);
    assert.match(copy.summary, /8/);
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
    const pathname = locale === "en" ? "/flux-3" : `/${locale}/flux-3`;
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    const title = `FLUX.3 Image — ${headlines[locale]} | Berryon`;
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === title));
    const image = metadata.find(
      (entry) => "property" in entry && entry.property === "og:image" && "content" in entry,
    );
    assert.equal(
      image && "content" in image ? image.content : undefined,
      marketingAssetUrl(leadSrc["flux-3-gallery-sign"]),
    );
  }
});

test("FLUX.3 page leads with the new stills and keeps the generator", () => {
  for (const locale of MARKETING_LOCALES) {
    const pathname = locale === "en" ? "/flux-3" : `/${locale}/flux-3`;
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>${escapeRegExp(headlines[locale])}</h1>`));
    assert.doesNotMatch(html, /<h1[^>]*>\s*FLUX\.3 Image\s*<\/h1>/);
    for (const slogan of slogans) assert.equal(html.includes(slogan), false, `${locale} ${slogan}`);
    for (const heading of wallHeadings) {
      assert.equal(html.includes(heading), false, `${locale} ${heading}`);
    }
    assert.match(html, /data-testid="model-generator"/);
    const generatorAt = html.indexOf('data-testid="model-generator"');
    const gallery = indexes(html, "gallery-sign.webp");
    const coat = indexes(html, "stone-coat.webp");
    const court = indexes(html, "rain-court.webp");
    const chair = indexes(html, "woven-chair.webp");
    const still = indexes(html, "flux-3-material-still-life.webp");
    assert.equal(gallery.length, 3, locale);
    assert.deepEqual([coat.length, court.length, chair.length, still.length], [1, 1, 1, 1]);
    assert.ok(gallery[1] !== undefined && gallery[1] < coat[0], locale);
    assert.ok(coat[0] < court[0], locale);
    assert.ok(court[0] < chair[0], locale);
    assert.ok(chair[0] < still[0], locale);
    assert.ok(still[0] < generatorAt, locale);
    assert.ok(generatorAt < gallery[2], locale);
    const withoutNegatives = html
      .replaceAll("no lettering anywhere", "")
      .replaceAll("no%20lettering%20anywhere", "")
      .replaceAll("no%2520lettering%2520anywhere", "");
    assert.equal(withoutNegatives.toLowerCase().includes("serum"), false, locale);
    assert.equal(withoutNegatives.toLowerCase().includes("botanical"), false, locale);
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
