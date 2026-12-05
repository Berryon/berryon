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
  "kling-3-0-court-crossover",
  "kling-3-0-scooter-orbit",
  "kling-3-0-citrus-spray",
  "kling-3-0-ridge-hiker",
] as const;

const exampleOrder = [...leadIds, "kling-3-0-motion", "kling-3-0-kite"] as const;

const cdn = {
  "/model-profiles/kling-3-0-court-crossover.mp4":
    "https://img.berryon.ai/marketing/seo/536a59ce889dc893/model-profiles/kling-3-0-court-crossover.mp4",
  "/model-profiles/kling-3-0-court-crossover-poster.webp":
    "https://img.berryon.ai/marketing/seo/e1cd355a071a78d1/model-profiles/kling-3-0-court-crossover-poster.webp",
  "/model-profiles/kling-3-0-scooter-orbit.mp4":
    "https://img.berryon.ai/marketing/seo/eb2fb09997ad087c/model-profiles/kling-3-0-scooter-orbit.mp4",
  "/model-profiles/kling-3-0-scooter-orbit-poster.webp":
    "https://img.berryon.ai/marketing/seo/a6dafd319f568130/model-profiles/kling-3-0-scooter-orbit-poster.webp",
  "/model-profiles/kling-3-0-citrus-spray.mp4":
    "https://img.berryon.ai/marketing/seo/d490c1313922e0f3/model-profiles/kling-3-0-citrus-spray.mp4",
  "/model-profiles/kling-3-0-citrus-spray-poster.webp":
    "https://img.berryon.ai/marketing/seo/34fd92cf6bb01c52/model-profiles/kling-3-0-citrus-spray-poster.webp",
  "/model-profiles/kling-3-0-ridge-hiker.mp4":
    "https://img.berryon.ai/marketing/seo/6e12d79c6ec5946d/model-profiles/kling-3-0-ridge-hiker.mp4",
  "/model-profiles/kling-3-0-ridge-hiker-poster.webp":
    "https://img.berryon.ai/marketing/seo/ead81baf944b7e7c/model-profiles/kling-3-0-ridge-hiker-poster.webp",
} as const;

const headlines = {
  en: "Real clips: court crossover, scooter orbit, citrus spray, ridge hike.",
  "zh-CN": "真实成片：球场交叉步、滑板车环绕、柑橘喷溅、山脊徒步。",
  ja: "実写クリップ：コートのクロスオーバー、スクーター周回、柑橘の飛沫、尾根のハイク。",
  ko: "실제 클립: 코트 크로스오버, 스쿠터 오빗, 시트러스 스프레이, 능선 하이킹.",
} as const;

const slogans = [
  "Make room for a story to unfold.",
  "给一个故事留出展开的时间。",
  "物語が展開する時間を。",
  "이야기가 펼쳐질 시간을 주세요.",
];

const copyBan = /serum|aurel|botanical|精华瓶|植物精华|セラム|세럼|kling\s*4(?:\.0)?|可灵\s*4/i;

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

test("Kling 3.0 leads with four real kling-v3-pro studies", () => {
  const profile = modelProfiles.find((item) => item.slug === "kling-3-0");
  assert.ok(profile);
  assert.deepEqual(profile.modelIds, ["kling-v3-pro"]);
  const examples = modelProfileExamples.filter((item) => item.slug === "kling-3-0");
  assert.deepEqual(
    examples.map((item) => item.id),
    [...exampleOrder],
  );
  assert.deepEqual(
    examples.slice(0, 4).map((item) => item.duration),
    [6, 7, 5, 6],
  );
  for (const example of examples.slice(0, 4)) {
    assert.equal(example.modelId, "kling-v3-pro");
    assert.equal(example.aspectRatio, "16:9");
    assert.equal(example.hasAudio, false);
    assert.equal(example.resolution, "1080p");
    assert.ok(example.poster);
    assert.equal(marketingAssetUrl(example.src), cdn[example.src as keyof typeof cdn]);
    assert.equal(marketingAssetUrl(example.poster), cdn[example.poster as keyof typeof cdn]);
    for (const locale of MARKETING_LOCALES) {
      assert.match(example.observation[locale], /kling-v3-pro/);
    }
  }
  assert.match(
    examples.find((item) => item.id === "kling-3-0-citrus-spray")?.prompt ?? "",
    /no bottles of serum/,
  );

  const publicDir = path.resolve(import.meta.dirname, "../../../public/model-profiles");
  for (const assetPath of Object.keys(cdn)) {
    assert.equal(existsSync(path.join(publicDir, path.basename(assetPath))), false, assetPath);
  }
});

test("Kling 3.0 titles and page copy stay fact-led in every locale", () => {
  const profile = modelProfiles.find((item) => item.slug === "kling-3-0");
  assert.ok(profile);
  for (const locale of MARKETING_LOCALES) {
    const copy: ModelProfileCopy = profile.copy[locale];
    assert.equal(copy.h1, headlines[locale]);
    assert.equal(copy.headline, headlines[locale]);
    assert.match(copy.summary, /kling-v3-pro/);
    assert.match(copy.summary, /3[–〜-]15/);
    assert.match(copy.limits, /kling-v3-pro/);
    assert.equal(
      copy.faqs.some((faq) => faq.answer.includes("kling-v3-pro")),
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
    const pathname = locale === "en" ? "/kling-3-0" : `/${locale}/kling-3-0`;
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    const title = `Kling 3.0 Pro — ${headlines[locale]} | Berryon`;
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

test("Kling 3.0 page renders the new clips before the paper boat and kite", () => {
  for (const locale of MARKETING_LOCALES) {
    const pathname = locale === "en" ? "/kling-3-0" : `/${locale}/kling-3-0`;
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>${escapeRegExp(headlines[locale])}</h1>`));
    assert.doesNotMatch(html, /<h1[^>]*>\s*Kling 3\.0 Pro\s*<\/h1>/);
    for (const slogan of slogans) assert.equal(html.includes(slogan), false, `${locale} ${slogan}`);
    assert.equal(html.includes("Aurel"), false);
    const withoutSerumNegative = html
      .replaceAll("no bottles of serum", "")
      .replaceAll("no%2520bottles%2520of%2520serum", "");
    assert.equal(withoutSerumNegative.toLowerCase().includes("serum"), false, locale);
    const court = indexes(html, "kling-3-0-court-crossover.mp4");
    const scooter = indexes(html, "kling-3-0-scooter-orbit.mp4");
    const citrus = indexes(html, "kling-3-0-citrus-spray.mp4");
    const ridge = indexes(html, "kling-3-0-ridge-hiker.mp4");
    const boat = indexes(html, "kling-3-0-motion.mp4");
    const kite = indexes(html, "kling-3-0-pro-kite-new.mp4");
    assert.equal(court.length, 2, locale);
    assert.deepEqual(
      [scooter.length, citrus.length, ridge.length, boat.length, kite.length],
      [1, 1, 1, 1, 1],
    );
    assert.ok(court[1] < scooter[0], locale);
    assert.ok(scooter[0] < citrus[0], locale);
    assert.ok(citrus[0] < ridge[0], locale);
    assert.ok(ridge[0] < boat[0], locale);
    assert.ok(boat[0] < kite[0], locale);
    assert.match(html, /kling-v3-pro/);
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
