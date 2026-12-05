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
import { MARKETING_LOCALES } from "../../../marketing/lib/i18n";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import * as page from "./model-introduction";

const leadIds = [
  "veo-3-1-platform-violin",
  "veo-3-1-coast-drone",
  "veo-3-1-ramen-pour",
  "veo-3-1-alley-bike",
] as const;

const exampleOrder = [
  ...leadIds,
  "veo-3-1-motion",
  "veo-3-1-standard-citrus-soda",
  "veo-3-1-terrarium",
] as const;

const leadModels = [
  "veo-3.1-generate-preview",
  "veo-3.1-generate-preview",
  "veo-3.1-fast-generate-preview",
  "veo-3.1-generate-preview",
] as const;

const cdn = {
  "/model-profiles/veo-3-1-platform-violin.mp4":
    "https://img.berryon.ai/marketing/seo/a602c541ed7ea569/model-profiles/veo-3-1-platform-violin.mp4",
  "/model-profiles/veo-3-1-platform-violin-poster.webp":
    "https://img.berryon.ai/marketing/seo/48fe0c98bc5436e0/model-profiles/veo-3-1-platform-violin-poster.webp",
  "/model-profiles/veo-3-1-coast-drone.mp4":
    "https://img.berryon.ai/marketing/seo/91960449894b052d/model-profiles/veo-3-1-coast-drone.mp4",
  "/model-profiles/veo-3-1-coast-drone-poster.webp":
    "https://img.berryon.ai/marketing/seo/768adcf1b4342cdd/model-profiles/veo-3-1-coast-drone-poster.webp",
  "/model-profiles/veo-3-1-ramen-pour.mp4":
    "https://img.berryon.ai/marketing/seo/8d7db35bb80f6813/model-profiles/veo-3-1-ramen-pour.mp4",
  "/model-profiles/veo-3-1-ramen-pour-poster.webp":
    "https://img.berryon.ai/marketing/seo/2e9c64730f103fdd/model-profiles/veo-3-1-ramen-pour-poster.webp",
  "/model-profiles/veo-3-1-alley-bike.mp4":
    "https://img.berryon.ai/marketing/seo/31672630d4061db2/model-profiles/veo-3-1-alley-bike.mp4",
  "/model-profiles/veo-3-1-alley-bike-poster.webp":
    "https://img.berryon.ai/marketing/seo/b24f888a72867b93/model-profiles/veo-3-1-alley-bike-poster.webp",
} as const;

const headlines = {
  en: "Real clips: platform violin, coast drone, ramen pour, alley bike.",
  "zh-CN": "真实成片：地铁小提琴、海岸航拍、拉面浇汤、雨巷骑行。",
  ja: "実写クリップ：駅のバイオリン、海岸ドローン、ラーメン注ぎ、雨の路地バイク。",
  ko: "실제 클립: 지하철 바이올린, 해변 드론, 라멘 붓기, 빗골목 자전거.",
} as const;

const slogans = [
  "Give a scene its movement—and its sound.",
  "让画面动起来，也让声音进入场景。",
  "シーンに動きと音を。",
  "장면에 움직임과 소리를 더하세요.",
];

const copyBan = /serum|精华瓶|セラム|세럼/i;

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

test("Veo 3.1 leads with four real quality and fast studies", () => {
  const profile = modelProfiles.find((item) => item.slug === "veo-3-1");
  assert.ok(profile);
  assert.deepEqual(profile.modelIds, ["veo-3.1-generate-preview", "veo-3.1-fast-generate-preview"]);
  const examples = modelProfileExamples.filter((item) => item.slug === "veo-3-1");
  assert.deepEqual(
    examples.map((item) => item.id),
    [...exampleOrder],
  );
  assert.deepEqual(
    examples.slice(0, 4).map((item) => item.duration),
    [6, 8, 4, 6],
  );
  assert.deepEqual(
    examples.slice(0, 4).map((item) => item.modelId),
    [...leadModels],
  );
  for (const example of examples.slice(0, 4)) {
    assert.equal(example.aspectRatio, "16:9");
    assert.equal(example.hasAudio, false);
    assert.equal(example.resolution, "720p");
    assert.ok(example.poster);
    assert.equal(marketingAssetUrl(example.src), cdn[example.src as keyof typeof cdn]);
    assert.equal(marketingAssetUrl(example.poster), cdn[example.poster as keyof typeof cdn]);
    assert.match(example.prompt, /readable lowercase text berryon\.ai/);
    assert.doesNotMatch(example.prompt, /\bno text\b|\bno logos\b|\bno brand\b/i);
    for (const locale of MARKETING_LOCALES) {
      assert.match(example.observation[locale], new RegExp(escapeRegExp(example.modelId)));
      assert.match(example.observation[locale], /berryon\.ai/);
    }
  }

  const publicDir = path.resolve(import.meta.dirname, "../../../public/model-profiles");
  for (const assetPath of Object.keys(cdn)) {
    assert.equal(existsSync(path.join(publicDir, path.basename(assetPath))), false, assetPath);
  }
});

test("Veo 3.1 titles and page copy stay fact-led in every locale", () => {
  const profile = modelProfiles.find((item) => item.slug === "veo-3-1");
  assert.ok(profile);
  for (const locale of MARKETING_LOCALES) {
    const copy: ModelProfileCopy = profile.copy[locale];
    assert.equal(copy.h1, headlines[locale]);
    assert.equal(copy.headline, headlines[locale]);
    assert.match(copy.summary, /veo-3\.1-generate-preview/);
    assert.match(copy.summary, /veo-3\.1-fast-generate-preview/);
    assert.match(copy.summary, /4.+6.+8/);
    assert.match(copy.limits, /veo-3\.1-generate-preview/);
    assert.match(copy.limits, /veo-3\.1-fast-generate-preview/);
    assert.equal(
      copy.faqs.some((faq) => faq.answer.includes("veo-3.1-generate-preview")),
      true,
    );
    assert.equal(
      copy.faqs.some((faq) => faq.answer.includes("veo-3.1-fast-generate-preview")),
      true,
    );
    const prose = JSON.stringify({
      h1: copy.h1,
      headline: copy.headline,
      summary: copy.summary,
      capabilities: copy.capabilities,
      limits: copy.limits,
      useCases: copy.useCases,
      workflow: copy.workflow,
      faqs: copy.faqs,
    });
    assert.equal(copyBan.test(prose), false, locale);
    for (const slogan of slogans) assert.equal(prose.includes(slogan), false, slogan);
    const pathname = locale === "en" ? "/veo-3-1" : `/${locale}/veo-3-1`;
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    const title = `Veo 3.1 — ${headlines[locale]} | Berryon`;
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === title));
    assert.ok(
      metadata.some(
        (entry) =>
          "name" in entry &&
          entry.name === "description" &&
          "content" in entry &&
          entry.content === (copy.seoDescription ?? copy.summary),
      ),
    );
  }
});

test("Veo 3.1 page renders the new clips before pottery, soda, and terrarium", () => {
  for (const locale of MARKETING_LOCALES) {
    const pathname = locale === "en" ? "/veo-3-1" : `/${locale}/veo-3-1`;
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>${escapeRegExp(headlines[locale])}</h1>`));
    assert.doesNotMatch(html, /<h1[^>]*>\s*Veo 3\.1\s*<\/h1>/);
    for (const slogan of slogans) assert.equal(html.includes(slogan), false, `${locale} ${slogan}`);
    assert.match(html, /berryon\.ai/);
    const withoutSerumNegative = html
      .replaceAll("no serum bottles", "")
      .replaceAll("no%20serum%20bottles", "")
      .replaceAll("no%2520serum%2520bottles", "");
    assert.equal(withoutSerumNegative.toLowerCase().includes("serum"), false, locale);
    const violin = indexes(html, "veo-3-1-platform-violin.mp4");
    const coast = indexes(html, "veo-3-1-coast-drone.mp4");
    const ramen = indexes(html, "veo-3-1-ramen-pour.mp4");
    const alley = indexes(html, "veo-3-1-alley-bike.mp4");
    const pottery = indexes(html, "veo-3-1-motion.mp4");
    const soda = indexes(html, "veo-3-1-standard-citrus-soda.mp4");
    const terrarium = indexes(html, "veo-3-1-fast-terrarium-new.mp4");
    assert.equal(violin.length, 2, locale);
    assert.deepEqual(
      [coast.length, ramen.length, alley.length, pottery.length, soda.length, terrarium.length],
      [1, 1, 1, 1, 1, 1],
    );
    assert.ok(violin[1] < coast[0], locale);
    assert.ok(coast[0] < ramen[0], locale);
    assert.ok(ramen[0] < alley[0], locale);
    assert.ok(alley[0] < pottery[0], locale);
    assert.ok(pottery[0] < soda[0], locale);
    assert.ok(soda[0] < terrarium[0], locale);
    assert.match(html, /veo-3\.1-generate-preview/);
    assert.match(html, /veo-3\.1-fast-generate-preview/);
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
