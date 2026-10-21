import assert from "node:assert/strict";
import test from "node:test";
import {
  getDefaultGptImage2Dimensions,
  quoteImageCredits,
  SIGNUP_BONUS_CREDITS,
} from "@repo/shared";
import { MARKETING_LOCALES } from "../lib/i18n";
import { marketingAssets } from "../lib/marketing-assets";
import { GPT_IMAGE_2_OG_SRC, gptImage2Lookbook } from "./gpt-image-2-lookbook";
import { gptImage2EditorialCopy } from "./locales/gpt-image-2-pilot";
import { getModelPageBySlug } from "./models";

const serumPattern = /serum|botanical|Aurel|精华|セラム|세럼/i;
const pageRatios = ["1:1", "4:5", "9:16", "16:9", "3:2", "2:3"] as const;

test("GPT Image 2 lookbook stills are unique APIMart runs with one brand mark", () => {
  assert.equal(gptImage2Lookbook.length, 7);
  assert.equal(
    new Set(gptImage2Lookbook.map((still) => still.taskId)).size,
    gptImage2Lookbook.length,
  );
  assert.equal(new Set(gptImage2Lookbook.map((still) => still.src)).size, gptImage2Lookbook.length);
  assert.equal(
    gptImage2Lookbook
      .filter((still) => still.branded)
      .map((still) => still.id)
      .join(),
    "plate",
  );
  for (const still of gptImage2Lookbook) {
    assert.equal(still.src.startsWith("/gpt-image-2/"), true);
    assert.equal(serumPattern.test(still.src + still.prompt), false);
    assert.equal(Boolean(marketingAssets[still.src]?.url), true);
    assert.equal(marketingAssets[still.src]?.width, still.width);
    assert.equal(marketingAssets[still.src]?.height, still.height);
  }
  assert.equal(Boolean(marketingAssets[GPT_IMAGE_2_OG_SRC]?.url), true);
  assert.equal(marketingAssets[GPT_IMAGE_2_OG_SRC]?.width, 1200);
  assert.equal(marketingAssets[GPT_IMAGE_2_OG_SRC]?.height, 630);
});

test("GPT Image 2 page copy stays serum-free and only names the brand on the plate", () => {
  const page = getModelPageBySlug("gpt-image-2");
  assert.ok(page);
  assert.deepEqual(page.relatedPrompts, []);
  for (const locale of MARKETING_LOCALES) {
    const editorial = gptImage2EditorialCopy[locale];
    const blob = JSON.stringify(editorial);
    assert.equal(serumPattern.test(blob), false, `${locale} editorial leaked serum copy`);
    for (const still of gptImage2Lookbook) {
      const card = editorial.cards[still.id];
      assert.ok(card.title.length > 0);
      assert.ok(card.alt.length > 0);
      const mentionsBrand = /berryon\.ai/i.test(`${card.alt} ${card.caption}`);
      assert.equal(mentionsBrand, still.branded, `${locale} ${still.id} brand mention`);
    }
  }
});

test("GPT Image 2 SERP copy leads with the model name", () => {
  const en = getModelPageBySlug("gpt-image-2", "en");
  const zh = getModelPageBySlug("gpt-image-2", "zh-CN");
  assert.ok(en);
  assert.ok(zh);
  assert.equal(en.seo.title, "GPT Image 2: Generate Campaign Stills | Berryon");
  assert.match(en.seo.title, /^GPT Image 2: .+ \| Berryon$/);
  assert.ok(en.seo.description.length <= 160);
  assert.match(en.seo.description, /GPT Image 2/);
  assert.match(en.seo.description, /Berryon/);
  assert.match(en.seo.description, /20 free credits/);
  assert.equal(
    /field watch|rangefinder|harbor poster|sneaker/i.test(en.seo.title + en.seo.description),
    false,
  );
  assert.equal(zh.seo.title, "GPT Image 2：生成写实广告静帧 | Berryon");
  assert.match(zh.seo.title, /^GPT Image 2：.+ \| Berryon$/);
  assert.ok(zh.seo.description.length <= 160);
  assert.match(zh.seo.description, /免费积分/);
  assert.match(zh.seo.description, /20/);
  assert.equal(
    /野战表|旁轴|爆炸图|港湾海报/.test(zh.seo.title + zh.seo.description + zh.title),
    false,
  );

  const ja = getModelPageBySlug("gpt-image-2", "ja");
  const ko = getModelPageBySlug("gpt-image-2", "ko");
  assert.ok(ja);
  assert.ok(ko);
  assert.match(ja.seo.title, /^GPT Image 2：.+ \| Berryon$/);
  assert.match(ko.seo.title, /^GPT Image 2: .+ \| Berryon$/);
  assert.equal(/フィールドウォッチ|필드 워치/.test(`${ja.seo.title} ${ko.seo.title}`), false);
});

test("signup credits cover a medium GPT Image 2 still and not high quality", () => {
  const mediums: number[] = [];
  const highs: number[] = [];
  const lows: number[] = [];
  for (const ratio of pageRatios) {
    const size = getDefaultGptImage2Dimensions(ratio);
    assert.ok(size);
    const quote = (quality: "low" | "medium" | "high") =>
      quoteImageCredits({
        aspectRatio: ratio,
        height: size.height,
        modelId: "gpt-image-2",
        numberOfImages: 1,
        quality,
        width: size.width,
      }).finalCredits;
    lows.push(quote("low"));
    mediums.push(quote("medium"));
    highs.push(quote("high"));
  }
  assert.deepEqual([...new Set(mediums)], [8]);
  assert.deepEqual([...new Set(lows)], [2]);
  assert.equal(Math.min(...highs), 24);
  assert.equal(Math.max(...highs), 30);
  assert.equal(SIGNUP_BONUS_CREDITS, 20);
  assert.ok(mediums.every((credits) => credits <= SIGNUP_BONUS_CREDITS));
  assert.ok(highs.every((credits) => credits > SIGNUP_BONUS_CREDITS));

  for (const locale of ["en", "zh-CN", "ja", "ko"] as const) {
    const page = getModelPageBySlug("gpt-image-2", locale);
    assert.ok(page);
    const free = page.faqs[0];
    assert.match(free.answer, /20/);
    assert.match(free.answer, /8/);
    assert.match(free.answer, /24/);
    assert.match(free.answer, /30/);
    assert.match(
      page.faqs[2].answer,
      /does not sell API access|不出售|販売しません|판매하지 않습니다/,
    );
  }
});
