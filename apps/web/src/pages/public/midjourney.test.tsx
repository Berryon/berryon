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
  "midjourney-night-fashion",
  "midjourney-strap-watch",
  "midjourney-harbor-sign",
  "midjourney-sneaker-wall",
] as const;

const exampleOrder = [...leadIds, "midjourney-8-2", "midjourney-8-1", "midjourney-7"] as const;

const leadSrc = {
  "midjourney-night-fashion": "/midjourney/night-fashion.webp",
  "midjourney-strap-watch": "/midjourney/strap-watch.webp",
  "midjourney-harbor-sign": "/midjourney/harbor-sign.webp",
  "midjourney-sneaker-wall": "/midjourney/sneaker-wall.webp",
} as const;

const headlines = {
  en: "Midjourney AI image generator",
  "zh-CN": "Midjourney AI 图片生成器",
  ja: "Midjourney AI画像生成",
  ko: "Midjourney AI 이미지 생성기",
} as const;

const slogans = [
  "Explore three generations of visual direction.",
  "探索三个版本的视觉表达。",
  "3 世代のビジュアル表現を探索。",
  "세 세대의 시각적 표현을 탐색하세요.",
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

test("Midjourney leads with four real 16:9 HD stills", () => {
  const profile = modelProfiles.find((item) => item.slug === "midjourney");
  assert.ok(profile);
  assert.equal(profile.layout, "visual");
  assert.deepEqual(profile.modelIds, ["midjourney-v8.2", "midjourney-v8.1", "midjourney-v7"]);
  const examples = modelProfileExamples.filter((item) => item.slug === "midjourney");
  assert.deepEqual(
    examples.map((item) => item.id),
    [...exampleOrder],
  );
  for (const example of examples.slice(0, 4)) {
    const src = leadSrc[example.id as keyof typeof leadSrc];
    assert.equal(example.kind, "image");
    assert.equal(example.modelId, "midjourney-v8.2");
    assert.equal(example.aspectRatio, "16:9");
    assert.equal(example.src, src);
    const asset = marketingAssets[src];
    assert.ok(asset);
    assert.equal(asset.width, 2944);
    assert.equal(asset.height, 1648);
    assert.equal(asset.contentType, "image/webp");
    assert.equal(marketingAssetUrl(src), asset.url);
    assert.match(asset.url, new RegExp(`${src}$`));
    const branded = example.id === "midjourney-night-fashion";
    if (branded) {
      assert.match(example.prompt, /berryon\.ai/);
    } else {
      assert.doesNotMatch(example.prompt, /berryon\.ai/i);
    }
    for (const locale of MARKETING_LOCALES) {
      if (branded) {
        assert.match(example.observation[locale], /berryon\.ai/);
      } else {
        assert.doesNotMatch(example.observation[locale], /berryon\.ai/i);
      }
      assert.match(example.observation[locale], /Midjourney 8\.2/);
      assert.match(example.observation[locale], /HD/);
    }
  }
  assert.equal(examples[4]?.src, "/model-profiles/midjourney-8-2-launch-new.webp");
  assert.equal(examples[5]?.src, "/model-profiles/midjourney-8-1-still-life-new.webp");
  assert.equal(examples[6]?.src, "/model-profiles/midjourney-7-material-study-new.webp");

  const publicDir = path.resolve(import.meta.dirname, "../../../public/midjourney");
  for (const src of Object.values(leadSrc)) {
    assert.equal(existsSync(path.join(publicDir, path.basename(src))), false, src);
  }
});

test("Midjourney titles use a keyword H1 instead of the slogan", () => {
  const profile = modelProfiles.find((item) => item.slug === "midjourney");
  assert.ok(profile);
  for (const locale of MARKETING_LOCALES) {
    const copy: ModelProfileCopy = profile.copy[locale];
    assert.equal(copy.h1, headlines[locale]);
    assert.equal(copy.headline, headlines[locale]);
    assert.match(copy.summary, /berryon\.ai/);
    assert.match(copy.summary, /HD/);
    assert.doesNotMatch(
      copy.summary,
      /each one shows berryon\.ai|每张都有 berryon\.ai|それぞれ berryon\.ai|각각 berryon\.ai/,
    );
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
    const pathname = locale === "en" ? "/midjourney" : `/${locale}/midjourney`;
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    const title = `Midjourney — ${headlines[locale]} | Berryon`;
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === title));
    const description = metadata.find((entry) => "name" in entry && entry.name === "description");
    assert.equal(
      description && "content" in description ? description.content : undefined,
      copy.seoDescription ?? copy.summary,
    );
    const image = metadata.find(
      (entry) => "property" in entry && entry.property === "og:image" && "content" in entry,
    );
    assert.equal(
      image && "content" in image ? image.content : undefined,
      marketingAssetUrl(leadSrc["midjourney-night-fashion"]),
    );
  }
});

test("Midjourney page leads with the new stills and keeps the generator", () => {
  for (const locale of MARKETING_LOCALES) {
    const pathname = locale === "en" ? "/midjourney" : `/${locale}/midjourney`;
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>${escapeRegExp(headlines[locale])}</h1>`));
    for (const slogan of slogans) assert.equal(html.includes(slogan), false, `${locale} ${slogan}`);
    for (const heading of wallHeadings) {
      assert.equal(html.includes(heading), false, `${locale} ${heading}`);
    }
    assert.match(html, /data-testid="model-generator"/);
    const generatorAt = html.indexOf('data-testid="model-generator"');
    const night = indexes(html, "night-fashion.webp");
    const watch = indexes(html, "strap-watch.webp");
    const harbor = indexes(html, "harbor-sign.webp");
    const sneaker = indexes(html, "sneaker-wall.webp");
    const olderWatch = indexes(html, "midjourney-8-2-launch-new.webp");
    const stillLife = indexes(html, "midjourney-8-1-still-life-new.webp");
    const mask = indexes(html, "midjourney-7-material-study-new.webp");
    assert.equal(night.length, 3, locale);
    assert.deepEqual(
      [
        watch.length,
        harbor.length,
        sneaker.length,
        olderWatch.length,
        stillLife.length,
        mask.length,
      ],
      [1, 1, 1, 1, 1, 1],
    );
    assert.ok(night[1] < watch[0], locale);
    assert.ok(watch[0] < harbor[0], locale);
    assert.ok(harbor[0] < sneaker[0], locale);
    assert.ok(sneaker[0] < olderWatch[0], locale);
    assert.ok(olderWatch[0] < stillLife[0], locale);
    assert.ok(stillLife[0] < mask[0], locale);
    assert.ok(mask[0] < generatorAt, locale);
    assert.ok(generatorAt < night[2], locale);
    const withoutNegatives = html
      .replaceAll("no other writing", "")
      .replaceAll("no other text", "")
      .replaceAll("No other text", "")
      .replaceAll("No other writing", "");
    assert.equal(withoutNegatives.toLowerCase().includes("serum"), false, locale);
    assert.equal(withoutNegatives.toLowerCase().includes("botanical"), false, locale);
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
