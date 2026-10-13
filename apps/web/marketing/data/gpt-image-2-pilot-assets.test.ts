import assert from "node:assert/strict";
import test from "node:test";
import { MARKETING_LOCALES } from "../lib/i18n";
import { gptImage2PilotAssets } from "./gpt-image-2-pilot-assets";
import { gptImage2EditorialCopy } from "./locales/gpt-image-2-pilot";
import { getModelPageBySlug } from "./models";

const serumPattern = /serum|botanical|Aurel|精华|セラム|세럼/i;
const galleryPaths = [
  "/gpt-image-2/volt-lane-sneakers.webp",
  "/gpt-image-2/northframe-desk.webp",
  "/gpt-image-2/harbor-300-exploded.webp",
  "/gpt-image-2/fog-overpass-poster.webp",
] as const;

test("GPT Image 2 pilot assets retain unique tracked requests", () => {
  const assets = Object.values(gptImage2PilotAssets);
  assert.equal(assets.length, 4);
  assert.equal(new Set(assets.map((asset) => asset.requestId)).size, assets.length);
  assert.deepEqual(assets.map((asset) => asset.src).sort(), [...galleryPaths].sort());
  assert.ok(assets.every((asset) => asset.src.startsWith("/gpt-image-2/")));
  assert.ok(assets.every((asset) => !serumPattern.test(asset.src)));
  assert.ok(
    assets.every(
      (asset) =>
        !/comparison-infographic|framework-matrix-card|process-map|coffee-table-editorial|prompts\/real/.test(
          asset.src,
        ),
    ),
  );
});

test("GPT Image 2 page copy and related prompts stay serum-free", () => {
  const page = getModelPageBySlug("gpt-image-2");
  assert.ok(page);
  assert.ok(!page.relatedPrompts.includes("botanical-serum-studio"));
  assert.ok(!page.relatedPrompts.includes("social-ad-variant-board"));
  assert.ok(!page.relatedPrompts.includes("paid-social-hook-frame"));
  assert.ok(!page.relatedPrompts.includes("comparison-infographic"));
  assert.ok(!page.relatedPrompts.includes("framework-matrix-card"));
  assert.ok(!page.relatedPrompts.includes("process-map-infographic"));
  assert.ok(!page.relatedPrompts.includes("coffee-table-editorial"));
  assert.ok(page.relatedPrompts.includes("volt-lane-sneakers"));
  assert.ok(page.relatedPrompts.includes("northframe-desk"));
  assert.ok(page.relatedPrompts.includes("harbor-300-exploded"));
  assert.ok(page.relatedPrompts.includes("fog-overpass-poster"));
  for (const locale of MARKETING_LOCALES) {
    const blob = JSON.stringify(gptImage2EditorialCopy[locale]);
    assert.equal(serumPattern.test(blob), false, `${locale} editorial leaked serum copy`);
    assert.equal(
      /dropper|process-map-infographic|prompts\/real/i.test(blob),
      false,
      `${locale} editorial leaked process-card or dropper copy`,
    );
    assert.ok(gptImage2EditorialCopy[locale].proofCaption.length > 0);
    for (const id of ["packshot", "editorial", "schematic", "poster"] as const) {
      assert.ok(gptImage2EditorialCopy[locale].items[id].strip.length > 0);
    }
  }
});

test("GPT Image 2 SERP copy leads with the model and an on-page tryout", () => {
  const en = getModelPageBySlug("gpt-image-2", "en");
  assert.ok(en);
  assert.equal(en.seo.title, "GPT Image 2: Try Field Watch, Desk & Harbor | Berryon");
  assert.match(en.seo.title, /^GPT Image 2: .+ \| Berryon$/);
  assert.match(en.seo.description, /^Try /);
  assert.match(en.seo.description, /field-watch packshot/i);
  assert.match(en.seo.description, /rangefinder desk/i);
  assert.match(en.seo.description, /exploded sneaker/i);
  assert.match(en.seo.description, /harbor poster/i);
  assert.ok(en.seo.description.length <= 160);
  assert.match(en.title, /titanium field watch/i);
  assert.match(en.title, /rangefinder desk/i);
  assert.match(en.title, /harbor poster/i);
  assert.equal(/generator|api lab|playground/i.test(en.seo.title), false);

  const zh = getModelPageBySlug("gpt-image-2", "zh-CN");
  assert.ok(zh);
  assert.equal(zh.seo.title, "GPT Image 2：试野战表、桌面与港湾海报 | Berryon");
  assert.match(zh.seo.description, /试用/);
  assert.match(zh.seo.description, /野战表/);
  assert.match(zh.seo.description, /旁轴桌面/);
  assert.match(zh.seo.description, /爆炸图/);
  assert.match(zh.seo.description, /港湾海报/);
  assert.match(zh.title, /钛金属野战表/);
  assert.match(zh.title, /旁轴桌面/);
  assert.match(zh.title, /港湾海报/);
  assert.equal(
    /\b(medium|generator|tryout|examples)\b/i.test(`${zh.seo.title} ${zh.seo.description}`),
    false,
  );

  const ja = getModelPageBySlug("gpt-image-2", "ja");
  const ko = getModelPageBySlug("gpt-image-2", "ko");
  assert.ok(ja);
  assert.ok(ko);
  assert.equal(ja.seo.title, "GPT Image 2：時計・机・港ポスターを試す | Berryon");
  assert.equal(ko.seo.title, "GPT Image 2: 워치·데스크·항구 포스터 시험 | Berryon");
  assert.match(ja.seo.title, /^GPT Image 2：.+ \| Berryon$/);
  assert.match(ko.seo.title, /^GPT Image 2: .+ \| Berryon$/);
  assert.match(ja.seo.description, /試す/);
  assert.match(ko.seo.description, /시험/);
  assert.match(ja.seo.description, /分解図/);
  assert.match(ko.seo.description, /분해도/);
  assert.match(ja.title, /フィールドウォッチ/);
  assert.match(ko.title, /필드 워치/);
  assert.equal(/\bmedium\b/i.test(`${ja.seo.description} ${ko.seo.description}`), false);
});
