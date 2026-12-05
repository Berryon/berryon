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
  "nano-banana-pro-trail-map",
  "nano-banana-pro-bilingual-tin",
  "nano-banana-pro-sneaker-board",
  "nano-banana-pro-berryon-desk",
] as const;

const exampleOrder = [...leadIds, "nano-banana-pro-coffee", "nano-banana-pro-still-life"] as const;

const cdn = {
  "/model-profiles/nano-banana-pro-trail-map.webp":
    "https://img.berryon.ai/marketing/seo/244e0ffa859f1969/model-profiles/nano-banana-pro-trail-map.webp",
  "/model-profiles/nano-banana-pro-bilingual-tin.webp":
    "https://img.berryon.ai/marketing/seo/fab7318660b4fefe/model-profiles/nano-banana-pro-bilingual-tin.webp",
  "/model-profiles/nano-banana-pro-sneaker-board.webp":
    "https://img.berryon.ai/marketing/seo/d3cf7416c3c9343c/model-profiles/nano-banana-pro-sneaker-board.webp",
  "/model-profiles/nano-banana-pro-berryon-desk.webp":
    "https://img.berryon.ai/marketing/seo/736c38ab863f4d88/model-profiles/nano-banana-pro-berryon-desk.webp",
} as const;

const headlines = {
  en: "Real stills: trail map, bilingual tin, sneaker board, berryon.ai desk.",
  "zh-CN": "真实成片：山径图解、双语茶罐、球鞋标注板、berryon.ai 桌面。",
  ja: "実写：トレイルマップ、二言語缶、スニーカー図解、berryon.ai デスク。",
  ko: "실제 스틸: 트레일 맵, 이중언어 틴, 스니커 보드, berryon.ai 책상.",
} as const;

const slogans = [
  "Give your ideas shape, detail and readable words.",
  "让想法有形状、有细节，也有清楚的文字。",
  "アイデアに形と細部、伝わる文字を。",
  "아이디어에 형태와 디테일, 읽히는 글자를 더하세요.",
];

const promptMarks = {
  "nano-banana-pro-trail-map": "RIDGE LOOP 12KM",
  "nano-banana-pro-bilingual-tin": "静山白茶",
  "nano-banana-pro-sneaker-board": "MESH UPPER",
  "nano-banana-pro-berryon-desk": "berryon.ai",
} as const;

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

test("Nano Banana Pro leads with four real stills before coffee and still life", () => {
  const profile = modelProfiles.find((item) => item.slug === "nano-banana-pro");
  assert.ok(profile);
  assert.deepEqual(profile.modelIds, ["nano-banana-pro"]);
  const examples = modelProfileExamples.filter((item) => item.slug === "nano-banana-pro");
  assert.deepEqual(
    examples.map((item) => item.id),
    [...exampleOrder],
  );
  for (const example of examples.slice(0, 4)) {
    assert.equal(example.kind, "image");
    assert.equal(example.modelId, "nano-banana-pro");
    assert.equal(example.aspectRatio, "16:9");
    assert.equal(marketingAssetUrl(example.src), cdn[example.src as keyof typeof cdn]);
    assert.match(
      example.prompt,
      new RegExp(escapeRegExp(promptMarks[example.id as keyof typeof promptMarks])),
    );
    for (const locale of MARKETING_LOCALES) {
      assert.ok(example.title[locale]);
      assert.ok(example.observation[locale]);
    }
  }
  assert.match(examples[1]?.prompt ?? "", /QUIET MOUNTAIN WHITE/);
  assert.match(examples[2]?.prompt ?? "", /FOAM MIDSOLE/);
  assert.match(examples[2]?.prompt ?? "", /RUBBER LUG/);
  assert.match(examples[2]?.prompt ?? "", /PULL TAB/);

  const publicDir = path.resolve(import.meta.dirname, "../../../public/model-profiles");
  for (const assetPath of Object.keys(cdn)) {
    assert.equal(existsSync(path.join(publicDir, path.basename(assetPath))), false, assetPath);
  }
});

test("Nano Banana Pro titles and page copy stay fact-led in every locale", () => {
  const profile = modelProfiles.find((item) => item.slug === "nano-banana-pro");
  assert.ok(profile);
  for (const locale of MARKETING_LOCALES) {
    const copy: ModelProfileCopy = profile.copy[locale];
    assert.equal(copy.h1, headlines[locale]);
    assert.equal(copy.headline, headlines[locale]);
    assert.match(copy.summary, /Gemini 3 Pro Image/);
    assert.match(copy.summary, /berryon\.ai/);
    assert.equal(copy.summary.includes("Google Search"), false, locale);
    assert.equal(copy.summary.includes("实时 Google"), false, locale);
    const prose = JSON.stringify({
      h1: copy.h1,
      headline: copy.headline,
      summary: copy.summary,
    });
    for (const slogan of slogans) assert.equal(prose.includes(slogan), false, slogan);
    const pathname = locale === "en" ? "/nano-banana-pro" : `/${locale}/nano-banana-pro`;
    const metadata = page.meta({ location: { pathname } } as Parameters<typeof page.meta>[0]) ?? [];
    const title = `Nano Banana Pro — ${headlines[locale]} | Berryon`;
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
    const image = metadata.find(
      (entry) => "property" in entry && entry.property === "og:image" && "content" in entry,
    );
    assert.equal(
      image && "content" in image ? image.content : undefined,
      cdn["/model-profiles/nano-banana-pro-trail-map.webp"],
    );
  }
});

test("Nano Banana Pro page renders the new stills before coffee and still life", () => {
  for (const locale of MARKETING_LOCALES) {
    const pathname = locale === "en" ? "/nano-banana-pro" : `/${locale}/nano-banana-pro`;
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(page.default)),
    );
    assert.match(html, new RegExp(`<h1[^>]*>${escapeRegExp(headlines[locale])}</h1>`));
    assert.doesNotMatch(html, /<h1[^>]*>\s*Nano Banana Pro\s*<\/h1>/);
    for (const slogan of slogans) assert.equal(html.includes(slogan), false, `${locale} ${slogan}`);
    const trail = indexes(html, "nano-banana-pro-trail-map.webp");
    const tin = indexes(html, "nano-banana-pro-bilingual-tin.webp");
    const sneaker = indexes(html, "nano-banana-pro-sneaker-board.webp");
    const desk = indexes(html, "nano-banana-pro-berryon-desk.webp");
    const coffee = indexes(html, "nano-banana-pro-coffee.webp");
    const stillLife = indexes(html, "nano-banana-pro-still-life.webp");
    assert.equal(trail.length, 3, locale);
    assert.deepEqual(
      [tin.length, sneaker.length, desk.length, coffee.length, stillLife.length],
      [1, 1, 1, 1, 1],
    );
    assert.ok(trail[2] < tin[0], locale);
    assert.ok(tin[0] < sneaker[0], locale);
    assert.ok(sneaker[0] < desk[0], locale);
    assert.ok(desk[0] < coffee[0], locale);
    assert.ok(coffee[0] < stillLife[0], locale);
  }
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
