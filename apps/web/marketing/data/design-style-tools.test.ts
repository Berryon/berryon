import assert from "node:assert/strict";
import test from "node:test";
import { DAILY_GRANT_CREDITS, quoteImageCredits, SIGNUP_BONUS_CREDITS } from "@repo/shared";
import { MARKETING_LOCALES } from "../lib/i18n";
import { marketingAssets } from "../lib/marketing-assets";
import { estimateMarketingToolCredits } from "../lib/marketing-tools-api";
import {
  designStyleSlugs,
  getDesignStyleExamples,
  getDesignStylePage,
  getDesignStyleSections,
  getDesignStyleTryExampleLabel,
} from "./design-style-tools";
import { getInternalToolPrompts, isFixedStyleMarketingTool } from "./internal-tool-prompts";
import { resolveToolPageFaqCopy } from "./locales/tool-page-sections";
import { getToolPageBySlug, isInlineMarketingToolSlug } from "./tools";

test("dreamcore and Fauvism use localized upload-driven fixed styles and distinct examples", () => {
  const sources = new Set<string>();
  for (const locale of MARKETING_LOCALES) {
    for (const slug of designStyleSlugs) {
      const page = getToolPageBySlug(slug, locale);
      const example = getDesignStyleExamples(slug, locale)?.examples[0];
      const [prompt] = getInternalToolPrompts(slug);
      assert.ok(page?.title && page.description && page.faqs.length >= 4);
      assert.equal(page.requiresReferenceImage, true);
      assert.equal(page.heroMode, "reference-redraw");
      assert.equal(isInlineMarketingToolSlug(slug), true);
      assert.equal(isFixedStyleMarketingTool(slug), true);
      assert.equal(prompt?.slug, page.promptPresetIds[0]);
      assert.equal(prompt?.prompt, "");
      assert.equal(prompt?.recommendedModel, "gpt-image-2.6-flare");
      assert.ok(example?.beforeSrc && example.afterSrc && example.note);
      assert.ok(getDesignStyleSections(slug, locale)?.steps.length);
      assert.ok(getDesignStyleTryExampleLabel(locale));
      if (locale === "en") {
        assert.equal(sources.has(example.beforeSrc), false);
        sources.add(example.beforeSrc);
      }
    }
  }
});

test("dreamcore lander copy matches Search queries and the real image quote", () => {
  const credits = quoteImageCredits({
    modelId: "gpt-image-2.6-flare",
    aspectRatio: "auto",
    imageSize: "1K",
    numberOfImages: 1,
    quality: "medium",
  }).finalCredits;
  const [prompt] = getInternalToolPrompts("ai-dreamcore-generator", "en");
  assert.equal(estimateMarketingToolCredits(prompt, { referenceImageCount: 1 }), credits);
  assert.equal(credits, 6);
  assert.equal(DAILY_GRANT_CREDITS, 0);
  assert.ok(credits <= SIGNUP_BONUS_CREDITS);

  const pages = Object.fromEntries(
    MARKETING_LOCALES.map((locale) => [
      locale,
      getToolPageBySlug("ai-dreamcore-generator", locale),
    ]),
  );
  for (const locale of MARKETING_LOCALES) {
    const page = pages[locale];
    assert.ok(page);
    assert.ok(page.seo.title.length <= 60, `${locale} title ${page.seo.title.length}`);
    assert.equal(page.seo.title.includes("Berryon"), false);
    assert.ok(
      page.seo.description.length <= 160,
      `${locale} description ${page.seo.description.length}`,
    );
    assert.equal(
      /動画|영상|视频|video/i.test(`${page.title} ${page.description} ${page.seo.description}`),
      false,
    );
    const faq = resolveToolPageFaqCopy(locale, page);
    assert.equal(faq.title.includes(" を"), false, faq.title);
    if (locale === "ja" || locale === "ko") {
      assert.equal(faq.title.startsWith(page.title), false, faq.title);
    }
  }

  const en = pages.en;
  const zh = pages["zh-CN"];
  const ja = pages.ja;
  const ko = pages.ko;
  assert.ok(en && zh && ja && ko);
  assert.match(`${en.title} ${en.seo.description}`, /dreamcore AI image generator/i);
  assert.match(zh.title, /梦核图像/);
  assert.match(zh.description, /一张照片/);
  assert.equal(zh.faqTitle, "生成前要确认的问题");
  assert.equal(resolveToolPageFaqCopy("zh-CN", zh).title.includes(" 生"), false);
  assert.equal(ja.title, "ドリームコア画像の作り方");
  assert.match(en.seo.title, /^Dreamcore AI Image Generator/);
  assert.match(zh.seo.title, /^AI 梦核图像生成器/);
  assert.match(ja.seo.title, /^ドリームコア画像12選と作り方/);
  assert.match(ko.seo.title, /^드림코어 캐릭터 만들기/);
  assert.match(ja.seo.description, /^ドリームコア画像の例12枚と作り方/);
  assert.equal(
    /作らない|만들지는 않습니다/.test(`${ja.seo.description} ${ko.seo.description}`),
    false,
  );
  assert.match(
    `${ja.title} ${ja.description} ${ja.primaryKeyword} ${ja.seo.description}`,
    /画像生成|AIで生成/,
  );
  assert.match(ja.description, /メーカー/);
  assert.match(ja.description, /加工/);
  assert.equal(ja.faqTitle, "作る前に確認すること");
  assert.deepEqual(
    ja.faqs.map((faq) => faq.question),
    [
      "ドリームコア画像の作り方は？",
      "iPhoneの写真でもドリームコア加工できますか？",
      "ぼかしやパステルのフィルターですか？",
      "被写体は完全に同じになりますか？",
      "ドリームコア画像の生成はいくらかかりますか？",
      "どんな写真を使えますか？",
    ],
  );
  const jaFaq = ja.faqs.map((faq) => `${faq.question} ${faq.answer}`).join("\n");
  assert.match(jaFaq, /アップロードし、ログインして生成します/);
  assert.match(jaFaq, /HEIC/);
  assert.match(jaFaq, /JPG、PNG、WebP/);
  assert.match(jaFaq, /20MB/);
  assert.match(jaFaq, new RegExp(`${credits}クレジット`));
  assert.match(jaFaq, new RegExp(`永続クレジット${SIGNUP_BONUS_CREDITS}`));
  assert.match(jaFaq, /動画にはなりません/);
  assert.equal(/無料/.test(jaFaq), false);

  assert.match(ko.title, /드림코어 캐릭터 만들기/);
  assert.equal(ko.primaryKeyword, "드림코어 캐릭터");
  assert.match(ko.seo.description, /^드림코어 캐릭터 만들기 사이트/);
  assert.match(`${ko.description} ${ko.seo.description}`, /캐릭터/);
  assert.match(ko.seo.description, /사이트/);
  assert.match(ko.description, /드림코어 이미지/);
  assert.match(ko.description, /처음부터 캐릭터를 만들지는 않습니다/);
  assert.equal(ko.faqTitle, "만들기 전에 확인할 점");
  const koCharacter = ko.faqs.find((faq) => faq.question === "드림코어 캐릭터를 만들 수 있나요?");
  assert.match(koCharacter?.answer ?? "", /새로 만들지는 않습니다/);
  assert.match(koCharacter?.answer ?? "", /캐릭터 아트나 인물 사진/);
  const koCost = ko.faqs.find((faq) => faq.question === "드림코어 이미지 한 장은 얼마인가요?");
  assert.match(koCost?.answer ?? "", new RegExp(`${credits}크레딧`));
  assert.match(koCost?.answer ?? "", new RegExp(`영구 크레딧 ${SIGNUP_BONUS_CREDITS}`));
  assert.match(ko.faqs.map((faq) => faq.answer).join("\n"), /영상은 만들지 않습니다/);
  assert.equal(
    /무료/.test(ko.faqs.map((faq) => `${faq.question} ${faq.answer}`).join("\n")),
    false,
  );
});

test("dreamcore shows retro-film studies with distinct sources", () => {
  const english = getDesignStyleExamples("ai-dreamcore-generator", "en");
  assert.equal(english?.examples.length, 12);
  assert.equal(english?.examples[0]?.title, "A bed left in the flower field");
  assert.equal(new Set(english?.examples.map((example) => example.beforeSrc)).size, 12);
  assert.ok(english?.examples.every((example) => example.afterSrc.includes("dreamcore-film-")));
  assert.equal(getDesignStyleExamples("ai-fauvism-generator", "en")?.examples.length, 1);
  const banned = /mcdonald|berryon\.ai|\btcl\b/i;
  for (const locale of MARKETING_LOCALES) {
    const section = getDesignStyleExamples("ai-dreamcore-generator", locale);
    assert.equal(section?.examples.length, 12);
    section?.examples.forEach((example, index) => {
      assert.equal(example.beforeSrc, english?.examples[index]?.beforeSrc);
      assert.equal(example.afterSrc, english?.examples[index]?.afterSrc);
      assert.equal(example.aspectRatio, english?.examples[index]?.aspectRatio);
      assert.ok(example.title && example.note);
      assert.equal(banned.test(`${example.title} ${example.note} ${example.beforeAlt}`), false);
      const source = marketingAssets[example.beforeSrc];
      const result = marketingAssets[example.afterSrc];
      assert.ok(source && source.bytes > 0 && source.bytes <= 200 * 1024, example.beforeSrc);
      assert.ok(result && result.bytes > 0 && result.bytes <= 200 * 1024, example.afterSrc);
      if (locale !== "en") {
        assert.notEqual(example.title, english?.examples[index]?.title);
        assert.notEqual(example.note, english?.examples[index]?.note);
      }
    });
  }
});

test("candy cane photo is its own server-prompted style with one example pair", () => {
  for (const locale of MARKETING_LOCALES) {
    const page = getDesignStylePage("ai-candy-cane-photo", locale);
    assert.equal(page?.route, "/ai-candy-cane-photo");
    assert.deepEqual(page?.promptPresetIds, ["photo-to-candy-cane"]);
    assert.equal(page?.requiresReferenceImage, true);
    const examples = getDesignStyleExamples("ai-candy-cane-photo", locale)?.examples;
    assert.equal(examples?.length, 1);
    assert.equal(examples?.[0]?.beforeSrc, "/design-tools/candy-cane-source.webp");
    assert.equal(examples?.[0]?.afterSrc, "/design-tools/candy-cane-result.webp");
  }
  assert.equal(
    getDesignStylePage("ai-candy-cane-photo", "en")?.seo.title,
    "AI Candy Cane Photoshoot: One Selfie to a Glam Christmas Portrait",
  );
});
