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
  "happy-horse-market-lanterns",
  "happy-horse-skate-park",
  "happy-horse-espresso-crema",
  "happy-horse-ferry-deck",
] as const;

const exampleOrder = [...leadIds, "happy-horse-motion", "happy-horse-robot"] as const;

const cdn = {
  "/model-profiles/happy-horse-market-lanterns.mp4":
    "https://img.berryon.ai/marketing/seo/564f3674b9582fba/model-profiles/happy-horse-market-lanterns.mp4",
  "/model-profiles/happy-horse-market-lanterns-poster.webp":
    "https://img.berryon.ai/marketing/seo/92b332f4f189ae04/model-profiles/happy-horse-market-lanterns-poster.webp",
  "/model-profiles/happy-horse-skate-park.mp4":
    "https://img.berryon.ai/marketing/seo/61ebf56b502dd823/model-profiles/happy-horse-skate-park.mp4",
  "/model-profiles/happy-horse-skate-park-poster.webp":
    "https://img.berryon.ai/marketing/seo/0d5df12aadc6a3b6/model-profiles/happy-horse-skate-park-poster.webp",
  "/model-profiles/happy-horse-espresso-crema.mp4":
    "https://img.berryon.ai/marketing/seo/85aa1311d726d44f/model-profiles/happy-horse-espresso-crema.mp4",
  "/model-profiles/happy-horse-espresso-crema-poster.webp":
    "https://img.berryon.ai/marketing/seo/05bc1d9c1809dc59/model-profiles/happy-horse-espresso-crema-poster.webp",
  "/model-profiles/happy-horse-ferry-deck.mp4":
    "https://img.berryon.ai/marketing/seo/337fdbdd50ff60ac/model-profiles/happy-horse-ferry-deck.mp4",
  "/model-profiles/happy-horse-ferry-deck-poster.webp":
    "https://img.berryon.ai/marketing/seo/8f8234a0ccdc31bc/model-profiles/happy-horse-ferry-deck-poster.webp",
} as const;

const generationPhrase = {
  en: /AI video generation/,
  "zh-CN": /AI 视频生成/,
  ja: /AI 動画生成/,
  ko: /AI 영상 생성/,
} as const;

const referenceLimit = {
  en: /nine reference images/,
  "zh-CN": /九张参考图/,
  ja: /最大 9 枚/,
  ko: /최대 9장/,
} as const;

const headlines = {
  en: "Happy Horse AI video generator (HappyHorse)",
  "zh-CN": "Happy Horse AI 视频生成器（HappyHorse）",
  ja: "Happy Horse AI 動画生成（HappyHorse）",
  ko: "Happy Horse AI 영상 생성기 (HappyHorse)",
} as const;

const slogans = [
  "Create a scene. Then reshape it.",
  "生成一个场景，再重新塑造它。",
  "シーンを作り、さらに作り変える。",
  "장면을 만들고, 다시 바꿔 보세요.",
];

const copyBan = /serum|botanical|精华瓶|植物精华|セラム|세럼|seedance/i;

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

test("HappyHorse leads with four real text-to-video studies", () => {
  const profile = modelProfiles.find((item) => item.slug === "happy-horse");
  assert.ok(profile);
  assert.deepEqual(profile.modelIds, ["happy-horse"]);
  const examples = modelProfileExamples.filter((item) => item.slug === "happy-horse");
  assert.deepEqual(
    examples.map((item) => item.id),
    [...exampleOrder],
  );
  assert.deepEqual(
    examples.slice(0, 4).map((item) => item.duration),
    [6, 7, 5, 8],
  );
  for (const example of examples.slice(0, 4)) {
    assert.equal(example.kind, "video");
    assert.equal(example.modelId, "happy-horse");
    assert.equal(example.aspectRatio, "16:9");
    assert.equal(example.hasAudio, true);
    assert.equal(example.resolution, "720p");
    assert.ok(example.poster);
    assert.equal(marketingAssetUrl(example.src), cdn[example.src as keyof typeof cdn]);
    assert.equal(marketingAssetUrl(example.poster), cdn[example.poster as keyof typeof cdn]);
    assert.match(example.prompt, /readable lowercase text berryon\.ai/);
    assert.doesNotMatch(example.prompt, /\bno text\b|\bno logos\b|\bno brand\b/i);
    for (const locale of MARKETING_LOCALES) {
      assert.match(example.observation[locale], /Berryon/);
      assert.match(example.observation[locale], /happy-horse/);
      assert.match(example.observation[locale], /berryon\.ai/);
    }
  }

  const publicDir = path.resolve(import.meta.dirname, "../../../public/model-profiles");
  for (const assetPath of Object.keys(cdn)) {
    assert.equal(existsSync(path.join(publicDir, path.basename(assetPath))), false, assetPath);
  }
});

test("HappyHorse titles and page copy stay fact-led in every locale", () => {
  const profile = modelProfiles.find((item) => item.slug === "happy-horse");
  assert.ok(profile);
  for (const locale of MARKETING_LOCALES) {
    const copy: ModelProfileCopy = profile.copy[locale];
    assert.equal(copy.h1, headlines[locale]);
    assert.equal(copy.headline, headlines[locale]);
    assert.match(copy.h1, /Happy Horse AI/);
    assert.match(copy.h1, /HappyHorse/);
    assert.match(copy.summary, /Happy Horse AI/);
    assert.match(copy.summary, /HappyHorse/);
    assert.match(copy.summary, /Happy Horse 1\.0/);
    assert.match(copy.summary, /720p/);
    assert.match(copy.summary, /1080p/);
    assert.match(copy.summary, generationPhrase[locale]);
    assert.match(copy.limits, /720p/);
    const faqText = copy.faqs.map((faq) => `${faq.question}\n${faq.answer}`).join("\n");
    assert.match(faqText, /Happy Horse AI/);
    assert.match(faqText, /HappyHorse/);
    assert.match(faqText, /Happy Horse 1\.0/);
    assert.match(faqText, generationPhrase[locale]);
    assert.match(faqText, referenceLimit[locale]);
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
    const pathname = locale === "en" ? "/happy-horse" : `/${locale}/happy-horse`;
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    const title = `HappyHorse 1.0 — ${headlines[locale]} | Berryon`;
    assert.ok(metadata.some((entry) => "title" in entry && entry.title === title));
    assert.ok(
      metadata.some(
        (entry) =>
          "name" in entry &&
          entry.name === "description" &&
          "content" in entry &&
          entry.content === copy.summary,
      ),
    );
    const image = metadata.find(
      (entry) => "property" in entry && entry.property === "og:image" && "content" in entry,
    );
    assert.equal(
      image && "content" in image ? image.content : undefined,
      cdn["/model-profiles/happy-horse-market-lanterns-poster.webp"],
    );
  }
});

test("HappyHorse page renders the new clips before the peach orbit and garden robot", () => {
  for (const locale of MARKETING_LOCALES) {
    const pathname = locale === "en" ? "/happy-horse" : `/${locale}/happy-horse`;
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>${escapeRegExp(headlines[locale])}</h1>`));
    assert.doesNotMatch(html, /<h1[^>]*>\s*HappyHorse 1\.0\s*<\/h1>/);
    for (const slogan of slogans) assert.equal(html.includes(slogan), false, `${locale} ${slogan}`);
    assert.match(html, /berryon\.ai/);
    const withoutSerumNegative = html
      .replaceAll("No serum bottles", "")
      .replaceAll("no serum bottles", "")
      .replaceAll("no serum", "")
      .replaceAll("No%20serum%20bottles", "")
      .replaceAll("no%20serum%20bottles", "")
      .replaceAll("no%20serum", "")
      .replaceAll("No%2520serum%2520bottles", "")
      .replaceAll("no%2520serum%2520bottles", "")
      .replaceAll("no%2520serum", "");
    assert.equal(withoutSerumNegative.toLowerCase().includes("serum"), false, locale);
    assert.equal(withoutSerumNegative.toLowerCase().includes("botanical"), false, locale);
    const lanterns = indexes(html, "happy-horse-market-lanterns.mp4");
    const skate = indexes(html, "happy-horse-skate-park.mp4");
    const crema = indexes(html, "happy-horse-espresso-crema.mp4");
    const ferry = indexes(html, "happy-horse-ferry-deck.mp4");
    const motion = indexes(html, "happy-horse-motion.mp4");
    const robot = indexes(html, "happy-horse-robot-new.mp4");
    assert.equal(lanterns.length, 2, locale);
    assert.deepEqual(
      [skate.length, crema.length, ferry.length, motion.length, robot.length],
      [1, 1, 1, 1, 1],
    );
    assert.ok(lanterns[1] < skate[0], locale);
    assert.ok(skate[0] < crema[0], locale);
    assert.ok(crema[0] < ferry[0], locale);
    assert.ok(ferry[0] < motion[0], locale);
    assert.ok(motion[0] < robot[0], locale);
    assert.match(html, /happy-horse/);
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
