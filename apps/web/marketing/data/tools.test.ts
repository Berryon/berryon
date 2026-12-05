import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { DAILY_GRANT_CREDITS, quoteUpscaleCredits, SIGNUP_BONUS_CREDITS } from "@repo/shared";
import { publicRouteEntries } from "../../public-routes";
import { MARKETING_LOCALES } from "../lib/i18n";
import { marketingAssets } from "../lib/marketing-assets";
import { estimateMarketingToolCredits } from "../lib/marketing-tools-api";
import { characterSheetProofAssets, getCharacterSheetProofCopy } from "./character-sheet-proof";
import { getInternalToolPrompts, isFixedStyleMarketingTool } from "./internal-tool-prompts";
import { logoGeneratorCopy } from "./locales/logo-generator";
import { getLogoStylePrompts } from "./logo-styles";
import { prompts } from "./prompts";
import { styleCollection } from "./style-collection";
import { getToolCategory } from "./tool-categories";
import { getToolPageExampleSection, getToolPageGallerySection } from "./tool-page-examples";
import {
  getInlineToolSlugForPrompt,
  getLocalizedToolPages,
  getToolPageBySlug,
  isInlineMarketingToolSlug,
  toolPages,
} from "./tools";

const publicRoot = path.join(import.meta.dirname, "../../public");

function exampleAssetBytes(src: string): number | undefined {
  if (marketingAssets[src]?.bytes) return marketingAssets[src].bytes;
  const local = path.join(publicRoot, src.replace(/^\//, ""));
  if (existsSync(local)) return statSync(local).size;
  return undefined;
}

test("fixed style tools including crayon and watermark cleanup default to GPT Image 2.5", () => {
  for (const style of styleCollection) {
    const slug = style.route.slice(1);
    if ("kind" in style && style.kind === "local") {
      assert.deepEqual(getInternalToolPrompts(slug), [], slug);
      continue;
    }
    if (slug === "clumsy-scribble-generator") continue;
    const [prompt] = getInternalToolPrompts(slug);
    assert.ok(prompt, slug);
    const model = "gpt-image-2.6-flare";
    assert.equal(prompt.recommendedModel, model, slug);
    assert.deepEqual(prompt.compatibleModels, [model], slug);
  }
  assert.equal(
    getInternalToolPrompts("ai-watermark-remover")[0]?.recommendedModel,
    "gpt-image-2.6-flare",
  );
});

test("prompt library upgrades GPT Image 2 recommendations while keeping explicit compatibility", () => {
  assert.ok(prompts.some((prompt) => prompt.recommendedModel === "gpt-image-2.6-flare"));
  assert.ok(prompts.every((prompt) => prompt.recommendedModel !== "gpt-image-2"));
  for (const prompt of prompts.filter((item) => item.compatibleModels.includes("gpt-image-2"))) {
    assert.ok(prompt.compatibleModels.includes("gpt-image-2.6-flare"), prompt.slug);
  }
});

test("keeps AI marketing tools limited to explicit image workflows", () => {
  const slugs = toolPages.map((page) => page.slug);

  assert.deepEqual(slugs, [
    "photo-to-illustration",
    "photo-to-oil-painting",
    "photo-to-crayon",
    "ai-dreamcore-generator",
    "ai-fauvism-generator",
    "ai-christmas-photo",
    "ai-candy-cane-photo",
    "ai-future-art-generator",
    "retro-geometric-poster-maker",
    "big-head-photo-maker",
    "ai-background-remover",
    "ai-watermark-remover",
    "ai-image-upscaler",
    "ai-logo-generator",
    "ai-character-sheet-generator",
    "ai-age-filter",
    "bald-filter",
    "buzz-cut-filter",
    "ai-hair-color-changer",
    "ai-product-photography",
    "photo-restoration",
    "photo-to-cartoon",
    "ai-vintage-poster-maker",
    "ai-80s-style",
    "ai-risograph-generator",
    "ai-cyanotype-generator",
    "ai-stipple-generator",
    "ai-woodcut-generator",
    "ai-etching-generator",
    "ai-linocut-generator",
    "ai-silkscreen-generator",
    "cut-paper-collage-maker",
  ]);
  assert.equal(slugs.includes("ai-background-generator"), false);
  assert.equal(slugs.includes("ai-product-photo-editor"), false);
  assert.equal(slugs.includes("ai-video-generator"), false);
  assert.equal(slugs.includes("ai-film-generator"), false);
  assert.equal(slugs.includes("ai-movie-trailer-generator"), false);
});

test("video intent landers are public routes, not image-tool slugs", () => {
  const routes = ["ai-video-generator", "ai-film-generator", "ai-movie-trailer-generator"] as const;
  const imageSlugs = toolPages.map((page) => page.slug);
  for (const route of routes) {
    assert.equal(imageSlugs.includes(route), false, route);
    assert.ok(
      publicRouteEntries.some(
        (entry) => entry.path === route && "locales" in entry && entry.locales.includes("zh-CN"),
      ),
      route,
    );
  }
});

test("does not route prompt presets through abstract inline tool pages", () => {
  assert.equal(getInlineToolSlugForPrompt("comparison-infographic"), undefined);
  assert.equal(getInlineToolSlugForPrompt("social-ad-variant-board"), undefined);
  assert.equal(getInlineToolSlugForPrompt("navy-field-watch-packshot"), undefined);
  assert.equal(getInlineToolSlugForPrompt("cinematic-product-push-in"), undefined);
});

test("routes only named behavior tools through inline generation", () => {
  assert.equal(isInlineMarketingToolSlug("gpt-image-2"), false);
  assert.equal(isInlineMarketingToolSlug("nano-banana-2"), false);
  assert.equal(isInlineMarketingToolSlug("ai-background-remover"), false);
  assert.equal(isInlineMarketingToolSlug("ai-logo-generator"), true);
  assert.equal(isInlineMarketingToolSlug("ai-dreamcore-generator"), true);
  assert.equal(isInlineMarketingToolSlug("ai-fauvism-generator"), true);
  assert.equal(isInlineMarketingToolSlug("ai-character-sheet-generator"), true);
  assert.equal(isInlineMarketingToolSlug("ai-age-filter"), true);
  assert.equal(isInlineMarketingToolSlug("photo-to-cartoon"), false);
  assert.equal(isInlineMarketingToolSlug("ai-vintage-poster-maker"), true);
  assert.equal(isInlineMarketingToolSlug("ai-risograph-generator"), true);
  assert.equal(isInlineMarketingToolSlug("ai-cyanotype-generator"), true);
  assert.equal(isInlineMarketingToolSlug("ai-stipple-generator"), true);
  assert.equal(isInlineMarketingToolSlug("ai-woodcut-generator"), true);
  assert.equal(isInlineMarketingToolSlug("ai-etching-generator"), true);
  assert.equal(isInlineMarketingToolSlug("ai-linocut-generator"), true);
  assert.equal(isInlineMarketingToolSlug("ai-silkscreen-generator"), true);
  assert.equal(isInlineMarketingToolSlug("cut-paper-collage-maker"), true);
});

test("requires a source image for character sheet generation", () => {
  const page = toolPages.find((candidate) => candidate.slug === "ai-character-sheet-generator");

  assert.equal(page?.requiresReferenceImage, true);
  assert.equal(page?.heroMode, "reference-redraw");
});

test("age filter uses one editable, localized prompt with an adult source photo", () => {
  const page = toolPages.find((candidate) => candidate.slug === "ai-age-filter");
  assert.equal(page?.requiresReferenceImage, true);
  assert.equal(isFixedStyleMarketingTool("ai-age-filter"), false);
  assert.equal(getToolCategory("/ai-age-filter"), "style");
  assert.deepEqual(page?.relatedTools, [
    "photo-to-anime",
    "photo-to-illustration",
    "ai-background-remover",
  ]);
  for (const candidate of toolPages) {
    assert.equal(
      candidate.relatedTools.includes("photo-to-cartoon"),
      false,
      `${candidate.slug} must not link to noindex photo-to-cartoon`,
    );
  }
  for (const slug of [
    "photo-to-illustration",
    "photo-to-oil-painting",
    "photo-to-crayon",
    "photo-to-cartoon",
    "ai-background-remover",
    "ai-image-upscaler",
  ]) {
    const peer = toolPages.find((candidate) => candidate.slug === slug);
    assert.ok(peer?.relatedTools.includes("ai-age-filter"), slug);
  }
  for (const locale of MARKETING_LOCALES) {
    const [prompt] = getInternalToolPrompts("ai-age-filter", locale);
    assert.equal(prompt?.slug, "age-edit-portrait");
    assert.ok(prompt.prompt.length > 20);
    assert.equal(getToolPageExampleSection("ai-age-filter", locale)?.examples.length, 2);
  }
});

test("bald and buzz cut filters are reference edits with two examples", () => {
  for (const slug of ["bald-filter", "buzz-cut-filter"] as const) {
    const page = toolPages.find((candidate) => candidate.slug === slug);
    assert.equal(page?.heroMode, "reference-redraw");
    assert.equal(page?.requiresReferenceImage, true);
    assert.equal(isInlineMarketingToolSlug(slug), true);
    for (const locale of MARKETING_LOCALES) {
      const [prompt] = getInternalToolPrompts(slug, locale);
      assert.ok(prompt, `${slug} ${locale}`);
      assert.ok(prompt.prompt.length > 20, `${slug} ${locale}`);
      assert.equal(
        getToolPageExampleSection(slug, locale)?.examples.length,
        2,
        `${slug} ${locale}`,
      );
    }
  }
});

test("character sheet signup credits cover the default turnaround sheet", () => {
  const prompt = prompts.find((item) => item.slug === "character-sheet-turnaround");
  assert.ok(prompt);
  assert.equal(prompt.recommendedModel, "gpt-image-2.6-flare");
  const credits = estimateMarketingToolCredits(prompt, { referenceImageCount: 1 });
  assert.equal(credits, 8);
  assert.equal(SIGNUP_BONUS_CREDITS, 100);
  assert.equal(DAILY_GRANT_CREDITS, 0);
  assert.ok(credits !== null && credits <= SIGNUP_BONUS_CREDITS);
  assert.equal(marketingAssets[characterSheetProofAssets.sourceSrc]?.width, 720);
  assert.equal(marketingAssets[characterSheetProofAssets.sourceSrc]?.height, 900);
  assert.equal(marketingAssets[characterSheetProofAssets.sheetSrc]?.width, 1536);
  assert.equal(marketingAssets[characterSheetProofAssets.sheetSrc]?.height, 1024);

  const serum = /serum|botanical|精华瓶|セラム|세럼/i;
  for (const locale of MARKETING_LOCALES) {
    const page = getToolPageBySlug("ai-character-sheet-generator", locale);
    const proof = getCharacterSheetProofCopy(locale);
    assert.ok(page);
    const titleHead = (page.seo.title.split("|")[0] ?? "").trim();
    assert.ok(titleHead.length <= 60, `${locale} title ${titleHead.length}: ${titleHead}`);
    assert.ok(
      page.seo.description.length <= 160,
      `${locale} description ${page.seo.description.length}`,
    );
    assert.equal(serum.test(JSON.stringify({ page, proof })), false, locale);
    assert.ok(proof.turnaroundTitle.length > 0);
    assert.ok(proof.sourceAlt.length > 0);
  }

  const en = getToolPageBySlug("ai-character-sheet-generator", "en");
  const zh = getToolPageBySlug("ai-character-sheet-generator", "zh-CN");
  const ko = getToolPageBySlug("ai-character-sheet-generator", "ko");
  assert.ok(en && zh && ko);
  assert.equal(en.title, "AI Character Sheet Generator & Turnaround");
  assert.equal(en.seo.title, "AI Character Sheet Generator: Consistent Turnaround | Berryon");
  assert.match(en.seo.description, /turnaround/i);
  assert.match(en.seo.description, /reference sheet/i);
  assert.match(en.seo.description, /100 free credits/);
  assert.equal(/Sign-in and credits required/.test(en.seo.description), false);
  assert.equal(zh.seo.title, "AI 角色设定表生成器：转面与参考表 | Berryon");
  assert.match(zh.seo.description, /100/);
  assert.match(zh.seo.description, /免费积分/);
  assert.match(`${ko.title} ${ko.seo.title} ${ko.seo.description}`, /캐릭터 턴어라운드/);
  assert.match(ko.faqs.map((faq) => faq.question).join("\n"), /캐릭터 시트 만들기/);
});

test("upscaler and logo landers match the query and the real credit quote", () => {
  assert.equal(SIGNUP_BONUS_CREDITS, 100);
  assert.equal(DAILY_GRANT_CREDITS, 0);
  const floor = quoteUpscaleCredits({
    factor: "x2",
    inputHeight: 1000,
    inputWidth: 1000,
  }).finalCredits;
  const large = quoteUpscaleCredits({
    factor: "x2",
    inputHeight: 3000,
    inputWidth: 4000,
  }).finalCredits;
  assert.equal(floor, 5);
  assert.ok(large > floor);
  const logoPrompt = getLogoStylePrompts()[0];
  assert.equal(logoPrompt?.recommendedModel, "gpt-image-2.6-flare");
  assert.equal(estimateMarketingToolCredits(logoPrompt), 6);
  assert.equal(estimateMarketingToolCredits(logoPrompt, { modelId: "gpt-image-2" }), 8);

  const upscalerPhrases = {
    en: [/AI image upscale/i, /AI image upscaler/i, /AI upscaler/i],
    "zh-CN": [/图片高清修复/, /AI 图片放大/, /AI 图片放大器/],
    ja: [/AI 画像アップスケール/, /AI アップスケーラー/, /AI 画像アップスケーラー/],
    ko: [/AI 이미지 업스케일/, /AI 업스케일러/, /AI 이미지 업스케일러/],
  } as const;
  const logoTrial = {
    en: /free to try/i,
    "zh-CN": /免费试用/,
    ja: /無料で試/,
    ko: /무료로 체험/,
  } as const;
  const overclaim =
    /unlimited free|completely free|100% free|free forever|no credit card|永久免费|完全免费|一直免费|무제한 무료|完全に無料/i;

  for (const locale of MARKETING_LOCALES) {
    const upscaler = getToolPageBySlug("ai-image-upscaler", locale);
    const logo = getToolPageBySlug("ai-logo-generator", locale);
    assert.ok(upscaler && logo);
    for (const page of [upscaler, logo]) {
      const titleHead = (page.seo.title.split("|")[0] ?? "").trim();
      assert.ok(titleHead.length > 0 && titleHead.length <= 60, `${locale} ${page.slug} title`);
      assert.ok(
        page.seo.description.length <= 160,
        `${locale} ${page.slug} description ${page.seo.description.length}`,
      );
      assert.match(page.seo.title, /\| Berryon$/);
    }
    const upscalerText = [
      upscaler.title,
      upscaler.description,
      upscaler.seo.title,
      upscaler.seo.description,
      ...upscaler.faqs.flatMap((faq) => [faq.question, faq.answer]),
    ].join("\n");
    for (const phrase of upscalerPhrases[locale]) assert.match(upscalerText, phrase);
    assert.match(upscalerText, /100/);
    assert.match(upscalerText, /5/);
    assert.equal(overclaim.test(upscalerText), false);
    assert.equal(/free|免费|無料|무료/i.test(upscalerText), false, upscalerText);

    const logoText = [
      logo.title,
      logo.description,
      logo.seo.title,
      logo.seo.description,
      ...logo.faqs.flatMap((faq) => [faq.question, faq.answer]),
    ].join("\n");
    assert.equal(logo.description, logoGeneratorCopy[locale].body);
    assert.match(logo.title, logoTrial[locale]);
    assert.match(logo.seo.title, logoTrial[locale]);
    assert.match(logo.seo.description, logoTrial[locale]);
    assert.match(logoText, /100/);
    assert.match(logoText, /6/);
    assert.match(logoText, /8/);
    assert.match(logoText, /GPT Image 2\.5/);
    assert.match(logoText, /GPT Image 2(?!\.5)/);
    assert.equal(overclaim.test(logoText), false);
  }

  const enLogo = getToolPageBySlug("ai-logo-generator", "en");
  assert.match(enLogo?.seo.description ?? "", /AI logo generator free to try/i);
  const enUpscaler = getToolPageBySlug("ai-image-upscaler", "en");
  assert.equal(enUpscaler?.title, "AI image upscale");
  assert.equal(enUpscaler?.seo.title, "AI Image Upscale | AI Upscaler | Berryon");
  const jaUpscaler = getToolPageBySlug("ai-image-upscaler", "ja");
  assert.equal(jaUpscaler?.title, "AI 画像アップスケール");
  assert.equal(jaUpscaler?.seo.title, "AI 画像アップスケール | AI アップスケーラー | Berryon");
  const koUpscaler = getToolPageBySlug("ai-image-upscaler", "ko");
  assert.equal(koUpscaler?.title, "AI 이미지 업스케일");
  assert.equal(koUpscaler?.seo.title, "AI 이미지 업스케일 | AI 업스케일러 | Berryon");

  const zhUpscaler = getToolPageBySlug("ai-image-upscaler", "zh-CN");
  assert.ok(zhUpscaler);
  assert.equal(zhUpscaler.title, "图片高清修复：AI 图片放大与 AI 图片放大器");
  assert.equal(zhUpscaler.seo.title, "图片高清修复 | AI 图片放大 | AI 图片放大器 | Berryon");
  assert.match(zhUpscaler.seo.description, /图片高清修复/);
  assert.equal(zhUpscaler.seo.title.includes("免费"), false);
  assert.equal(zhUpscaler.seo.description.includes("免费"), false);
  const hdRestoreFaq = zhUpscaler.faqs.find((faq) => faq.question.includes("图片高清修复"));
  assert.ok(hdRestoreFaq);
  assert.equal(hdRestoreFaq.question, "图片高清修复和照片高清修复一样吗？");
  assert.match(hdRestoreFaq.answer, /照片高清修复/);
  assert.match(hdRestoreFaq.answer, /这一页的高清修复/);
  assert.match(hdRestoreFaq.answer, /100/);
  assert.match(hdRestoreFaq.answer, /5/);
});

test("ships distinct, lightweight character sheet formats", () => {
  const gallery = getToolPageGallerySection("ai-character-sheet-generator", "en");

  assert.equal(gallery?.examples.length, 6);
  assert.equal(new Set(gallery?.examples.map((example) => example.src)).size, 6);
  for (const example of gallery?.examples ?? []) {
    assert.ok(
      marketingAssets[example.src]?.bytes <= 200 * 1024,
      `${example.src} exceeds 200KB or is unpublished`,
    );
  }
});

test("localized tool pages expose fixed and inline image tools", () => {
  const localizedSlugs = getLocalizedToolPages("zh-CN").map((page) => page.slug);

  assert.deepEqual(localizedSlugs, [
    "photo-to-illustration",
    "photo-to-oil-painting",
    "photo-to-crayon",
    "ai-dreamcore-generator",
    "ai-fauvism-generator",
    "ai-christmas-photo",
    "ai-candy-cane-photo",
    "ai-future-art-generator",
    "retro-geometric-poster-maker",
    "big-head-photo-maker",
    "ai-background-remover",
    "ai-watermark-remover",
    "ai-image-upscaler",
    "ai-logo-generator",
    "ai-character-sheet-generator",
    "ai-age-filter",
    "bald-filter",
    "buzz-cut-filter",
    "ai-hair-color-changer",
    "ai-product-photography",
    "photo-restoration",
    "photo-to-cartoon",
    "ai-vintage-poster-maker",
    "ai-80s-style",
    "ai-risograph-generator",
    "ai-cyanotype-generator",
    "ai-stipple-generator",
    "ai-woodcut-generator",
    "ai-etching-generator",
    "ai-linocut-generator",
    "ai-silkscreen-generator",
    "cut-paper-collage-maker",
  ]);
});

test("runs vintage poster maker as an upload-driven transformation", () => {
  const page = toolPages.find((candidate) => candidate.slug === "ai-vintage-poster-maker");
  const section = getToolPageExampleSection("ai-vintage-poster-maker", "en");
  const internalPrompts = getInternalToolPrompts("ai-vintage-poster-maker");
  const publicPromptSlugs = new Set(prompts.map((prompt) => prompt.slug));

  assert.equal(page?.requiresReferenceImage, true);
  assert.equal(page?.heroMode, "reference-redraw");
  assert.deepEqual(page?.promptPresetIds, ["photo-to-vintage-poster"]);
  assert.deepEqual(
    internalPrompts.map((prompt) => prompt.slug),
    ["photo-to-vintage-poster"],
  );
  assert.equal(internalPrompts[0]?.prompt, "");
  assert.equal(publicPromptSlugs.has("photo-to-vintage-poster"), false);
  assert.equal(section?.examples.length, 8);
  assert.equal(new Set(section?.examples.map((example) => example.beforeSrc)).size, 8);
  assert.equal(new Set(section?.examples.map((example) => example.afterSrc)).size, 8);
  for (const example of section?.examples ?? []) {
    for (const src of [example.beforeSrc, example.afterSrc]) {
      assert.ok(
        marketingAssets[src]?.bytes <= 200 * 1024,
        `${src} exceeds 200KB or is unpublished`,
      );
    }
  }
});

test("runs the 80s style filter as an upload-driven transformation", () => {
  const page = toolPages.find((candidate) => candidate.slug === "ai-80s-style");
  const section = getToolPageExampleSection("ai-80s-style", "en");
  const internalPrompts = getInternalToolPrompts("ai-80s-style");
  const publicPromptSlugs = new Set(prompts.map((prompt) => prompt.slug));

  assert.equal(page?.requiresReferenceImage, true);
  assert.equal(page?.heroMode, "reference-redraw");
  assert.equal(page?.primaryKeyword, "80s photo filter");
  assert.match(page?.title ?? "", /What Would I Look Like in the 80s\?/);
  assert.ok((page?.seo.title.split("|")[0] ?? "").trim().length <= 60);
  assert.deepEqual(page?.promptPresetIds, ["photo-to-80s-style"]);
  assert.deepEqual(
    internalPrompts.map((prompt) => prompt.slug),
    ["photo-to-80s-style"],
  );
  assert.equal(internalPrompts[0]?.prompt, "");
  assert.equal(publicPromptSlugs.has("photo-to-80s-style"), false);
  assert.equal(section?.examples.length, 4);
  assert.equal(new Set(section?.examples.map((example) => example.beforeSrc)).size, 4);
  assert.equal(new Set(section?.examples.map((example) => example.afterSrc)).size, 4);
  for (const example of section?.examples ?? []) {
    for (const src of [example.beforeSrc, example.afterSrc]) {
      assert.ok(
        marketingAssets[src]?.bytes <= 200 * 1024,
        `${src} exceeds 200KB or is unpublished`,
      );
    }
  }
});

test("runs risograph generator as an upload-driven transformation", () => {
  const page = toolPages.find((candidate) => candidate.slug === "ai-risograph-generator");
  const section = getToolPageExampleSection("ai-risograph-generator", "en");
  const internalPrompts = getInternalToolPrompts("ai-risograph-generator");
  const publicPromptSlugs = new Set(prompts.map((prompt) => prompt.slug));

  assert.equal(page?.requiresReferenceImage, true);
  assert.equal(page?.heroMode, "reference-redraw");
  assert.equal(page?.primaryKeyword, "risograph generator");
  assert.deepEqual(page?.promptPresetIds, ["photo-to-risograph"]);
  assert.deepEqual(
    internalPrompts.map((prompt) => prompt.slug),
    ["photo-to-risograph"],
  );
  assert.equal(internalPrompts[0]?.prompt, "");
  assert.equal(publicPromptSlugs.has("photo-to-risograph"), false);
  assert.equal(section?.examples.length, 8);
  assert.equal(new Set(section?.examples.map((example) => example.beforeSrc)).size, 8);
  assert.equal(new Set(section?.examples.map((example) => example.afterSrc)).size, 8);
  for (const example of section?.examples ?? []) {
    for (const src of [example.beforeSrc, example.afterSrc]) {
      assert.ok(
        marketingAssets[src]?.bytes <= 200 * 1024,
        `${src} exceeds 200KB or is unpublished`,
      );
    }
  }
});

test("runs cyanotype generator as an upload-driven transformation", () => {
  const page = toolPages.find((candidate) => candidate.slug === "ai-cyanotype-generator");
  const section = getToolPageExampleSection("ai-cyanotype-generator", "en");
  const internalPrompts = getInternalToolPrompts("ai-cyanotype-generator");
  const publicPromptSlugs = new Set(prompts.map((prompt) => prompt.slug));

  assert.equal(page?.requiresReferenceImage, true);
  assert.equal(page?.heroMode, "reference-redraw");
  assert.equal(page?.primaryKeyword, "cyanotype generator");
  assert.deepEqual(page?.promptPresetIds, ["photo-to-cyanotype"]);
  assert.deepEqual(
    internalPrompts.map((prompt) => prompt.slug),
    ["photo-to-cyanotype"],
  );
  assert.equal(internalPrompts[0]?.prompt, "");
  assert.equal(publicPromptSlugs.has("photo-to-cyanotype"), false);
  assert.equal(section?.examples.length, 8);
  assert.equal(new Set(section?.examples.map((example) => example.beforeSrc)).size, 8);
  assert.equal(new Set(section?.examples.map((example) => example.afterSrc)).size, 8);
  for (const example of section?.examples ?? []) {
    for (const src of [example.beforeSrc, example.afterSrc]) {
      assert.ok(
        marketingAssets[src]?.bytes <= 200 * 1024,
        `${src} exceeds 200KB or is unpublished`,
      );
    }
  }
});

test("runs stipple generator as an upload-driven transformation", () => {
  const page = toolPages.find((candidate) => candidate.slug === "ai-stipple-generator");
  const section = getToolPageExampleSection("ai-stipple-generator", "en");
  const internalPrompts = getInternalToolPrompts("ai-stipple-generator");
  const publicPromptSlugs = new Set(prompts.map((prompt) => prompt.slug));

  assert.equal(page?.requiresReferenceImage, true);
  assert.equal(page?.heroMode, "reference-redraw");
  assert.equal(page?.primaryKeyword, "ai stipple generator");
  assert.deepEqual(page?.promptPresetIds, ["photo-to-stipple"]);
  assert.deepEqual(
    internalPrompts.map((prompt) => prompt.slug),
    ["photo-to-stipple"],
  );
  assert.equal(internalPrompts[0]?.prompt, "");
  assert.equal(internalPrompts[0]?.recommendedModel, "gpt-image-2.6-flare");
  assert.deepEqual(internalPrompts[0]?.compatibleModels, ["gpt-image-2.6-flare"]);
  assert.equal(publicPromptSlugs.has("photo-to-stipple"), false);
  assert.equal(section?.examples.length, 8);
  assert.equal(new Set(section?.examples.map((example) => example.beforeSrc)).size, 8);
  assert.equal(new Set(section?.examples.map((example) => example.afterSrc)).size, 8);
  for (const example of section?.examples ?? []) {
    for (const src of [example.beforeSrc, example.afterSrc]) {
      assert.ok(
        marketingAssets[src]?.bytes <= 200 * 1024,
        `${src} exceeds 200KB or is unpublished`,
      );
    }
  }
});

test("runs woodcut generator as an upload-driven transformation", () => {
  const page = toolPages.find((candidate) => candidate.slug === "ai-woodcut-generator");
  const section = getToolPageExampleSection("ai-woodcut-generator", "en");
  const internalPrompts = getInternalToolPrompts("ai-woodcut-generator");
  const publicPromptSlugs = new Set(prompts.map((prompt) => prompt.slug));

  assert.equal(page?.requiresReferenceImage, true);
  assert.equal(page?.heroMode, "reference-redraw");
  assert.equal(page?.primaryKeyword, "ai woodcut generator");
  assert.deepEqual(page?.promptPresetIds, ["photo-to-woodcut"]);
  assert.deepEqual(
    internalPrompts.map((prompt) => prompt.slug),
    ["photo-to-woodcut"],
  );
  assert.equal(internalPrompts[0]?.prompt, "");
  assert.equal(internalPrompts[0]?.recommendedModel, "gpt-image-2.6-flare");
  assert.deepEqual(internalPrompts[0]?.compatibleModels, ["gpt-image-2.6-flare"]);
  assert.equal(publicPromptSlugs.has("photo-to-woodcut"), false);
  assert.equal(section?.examples.length, 8);
  assert.equal(new Set(section?.examples.map((example) => example.beforeSrc)).size, 8);
  assert.equal(new Set(section?.examples.map((example) => example.afterSrc)).size, 8);
  for (const example of section?.examples ?? []) {
    for (const src of [example.beforeSrc, example.afterSrc]) {
      const bytes = exampleAssetBytes(src);
      assert.ok(
        bytes !== undefined && bytes <= 200 * 1024,
        `${src} exceeds 200KB or is unpublished`,
      );
    }
  }
});

test("runs etching generator as an upload-driven transformation", () => {
  const page = toolPages.find((candidate) => candidate.slug === "ai-etching-generator");
  const section = getToolPageExampleSection("ai-etching-generator", "en");
  const internalPrompts = getInternalToolPrompts("ai-etching-generator");
  const publicPromptSlugs = new Set(prompts.map((prompt) => prompt.slug));

  assert.equal(page?.requiresReferenceImage, true);
  assert.equal(page?.heroMode, "reference-redraw");
  assert.equal(page?.primaryKeyword, "ai etching generator");
  assert.deepEqual(page?.promptPresetIds, ["photo-to-etching"]);
  assert.deepEqual(
    internalPrompts.map((prompt) => prompt.slug),
    ["photo-to-etching"],
  );
  assert.equal(internalPrompts[0]?.prompt, "");
  assert.equal(internalPrompts[0]?.recommendedModel, "gpt-image-2.6-flare");
  assert.deepEqual(internalPrompts[0]?.compatibleModels, ["gpt-image-2.6-flare"]);
  assert.equal(publicPromptSlugs.has("photo-to-etching"), false);
  assert.equal(section?.examples.length, 8);
  assert.equal(new Set(section?.examples.map((example) => example.beforeSrc)).size, 8);
  assert.equal(new Set(section?.examples.map((example) => example.afterSrc)).size, 8);
  assert.ok(
    page?.faqs.some((faq) => /woodcut|laser engraving/i.test(`${faq.question} ${faq.answer}`)),
  );
  for (const example of section?.examples ?? []) {
    for (const src of [example.beforeSrc, example.afterSrc]) {
      const bytes = exampleAssetBytes(src);
      assert.ok(
        bytes !== undefined && bytes <= 200 * 1024,
        `${src} exceeds 200KB or is unpublished`,
      );
    }
  }
});

test("runs linocut generator as an upload-driven transformation", () => {
  const page = toolPages.find((candidate) => candidate.slug === "ai-linocut-generator");
  const section = getToolPageExampleSection("ai-linocut-generator", "en");
  const internalPrompts = getInternalToolPrompts("ai-linocut-generator");
  const publicPromptSlugs = new Set(prompts.map((prompt) => prompt.slug));

  assert.equal(page?.requiresReferenceImage, true);
  assert.equal(page?.heroMode, "reference-redraw");
  assert.equal(page?.primaryKeyword, "ai linocut generator");
  assert.deepEqual(page?.promptPresetIds, ["photo-to-linocut"]);
  assert.deepEqual(
    internalPrompts.map((prompt) => prompt.slug),
    ["photo-to-linocut"],
  );
  assert.equal(internalPrompts[0]?.prompt, "");
  assert.equal(internalPrompts[0]?.recommendedModel, "gpt-image-2.6-flare");
  assert.deepEqual(internalPrompts[0]?.compatibleModels, ["gpt-image-2.6-flare"]);
  assert.equal(publicPromptSlugs.has("photo-to-linocut"), false);
  assert.equal(section?.examples.length, 8);
  assert.equal(new Set(section?.examples.map((example) => example.beforeSrc)).size, 8);
  assert.equal(new Set(section?.examples.map((example) => example.afterSrc)).size, 8);
  assert.ok(
    page?.faqs.some((faq) =>
      /woodcut|etching|stipple|cyanotype|risograph/i.test(`${faq.question} ${faq.answer}`),
    ),
  );
  for (const example of section?.examples ?? []) {
    for (const src of [example.beforeSrc, example.afterSrc]) {
      const bytes = exampleAssetBytes(src);
      assert.ok(
        bytes !== undefined && bytes <= 200 * 1024,
        `${src} exceeds 200KB or is unpublished`,
      );
    }
  }
});

test("runs silkscreen generator as an upload-driven transformation", () => {
  const page = toolPages.find((candidate) => candidate.slug === "ai-silkscreen-generator");
  const section = getToolPageExampleSection("ai-silkscreen-generator", "en");
  const internalPrompts = getInternalToolPrompts("ai-silkscreen-generator");
  const publicPromptSlugs = new Set(prompts.map((prompt) => prompt.slug));

  assert.equal(page?.requiresReferenceImage, true);
  assert.equal(page?.heroMode, "reference-redraw");
  assert.equal(page?.primaryKeyword, "ai silkscreen generator");
  assert.deepEqual(page?.promptPresetIds, ["photo-to-silkscreen"]);
  assert.deepEqual(
    internalPrompts.map((prompt) => prompt.slug),
    ["photo-to-silkscreen"],
  );
  assert.equal(internalPrompts[0]?.prompt, "");
  assert.equal(internalPrompts[0]?.recommendedModel, "gpt-image-2.6-flare");
  assert.deepEqual(internalPrompts[0]?.compatibleModels, ["gpt-image-2.6-flare"]);
  assert.equal(publicPromptSlugs.has("photo-to-silkscreen"), false);
  assert.equal(section?.examples.length, 8);
  assert.equal(new Set(section?.examples.map((example) => example.beforeSrc)).size, 8);
  assert.equal(new Set(section?.examples.map((example) => example.afterSrc)).size, 8);
  assert.ok(
    page?.faqs.some((faq) =>
      /linocut|woodcut|etching|risograph/i.test(`${faq.question} ${faq.answer}`),
    ),
  );
  for (const example of section?.examples ?? []) {
    for (const src of [example.beforeSrc, example.afterSrc]) {
      const bytes = exampleAssetBytes(src);
      assert.ok(
        bytes !== undefined && bytes <= 200 * 1024,
        `${src} exceeds 200KB or is unpublished`,
      );
    }
  }
});

test("runs cut paper collage as a reference-image generation tool", () => {
  const page = toolPages.find((candidate) => candidate.slug === "cut-paper-collage-maker");
  const section = getToolPageExampleSection("cut-paper-collage-maker", "en");
  const internalPrompts = getInternalToolPrompts("cut-paper-collage-maker");
  const publicPromptSlugs = new Set(prompts.map((prompt) => prompt.slug));

  assert.equal(page?.requiresReferenceImage, true);
  assert.equal(page?.heroMode, "reference-redraw");
  assert.equal(page?.title, "Tulips, a cafe, and a coast in sparse paper");
  assert.equal(page?.seo.title, "Cut Paper Collage: Tulips, Cafe & Coast | Berryon");
  assert.ok((page?.seo.title.split("|")[0] ?? "").trim().length <= 60);
  assert.match(page?.seo.description ?? "", /tulips/i);
  assert.match(page?.seo.description ?? "", /cafe/i);
  assert.match(page?.seo.description ?? "", /coast/i);
  assert.deepEqual(page?.relatedTools, [
    "ai-vintage-poster-maker",
    "ai-risograph-generator",
    "ai-cyanotype-generator",
  ]);
  const zhPage = getLocalizedToolPages("zh-CN").find(
    (candidate) => candidate.slug === "cut-paper-collage-maker",
  );
  assert.equal(zhPage?.title, "郁金香、咖啡馆与海岸，收成留白剪纸");
  assert.equal(zhPage?.seo.title, "剪纸拼贴：郁金香、咖啡馆与海岸留白 | Berryon");
  assert.match(zhPage?.seo.description ?? "", /郁金香/);
  assert.match(zhPage?.seo.description ?? "", /咖啡馆/);
  assert.match(zhPage?.seo.description ?? "", /海岸/);
  assert.deepEqual(page?.promptPresetIds, ["photo-to-minimalist-cut-paper-collage"]);
  assert.deepEqual(
    internalPrompts.map((prompt) => prompt.slug),
    ["photo-to-minimalist-cut-paper-collage"],
  );
  assert.equal(internalPrompts[0]?.prompt, "");
  assert.equal(publicPromptSlugs.has("photo-to-minimalist-cut-paper-collage"), false);
  assert.equal(section?.examples.length, 8);
  assert.deepEqual(
    section?.examples.slice(0, 4).map((example) => example.afterSrc),
    [
      "/style-collection/collage-after.webp",
      "/cut-paper-collage/cafe-after.webp",
      "/cut-paper-collage/coast-after.webp",
      "/cut-paper-collage/alpine-after.webp",
    ],
  );
  for (const example of section?.examples ?? []) {
    for (const src of [example.beforeSrc, example.afterSrc]) {
      assert.ok(
        marketingAssets[src]?.bytes <= 200 * 1024,
        `${src} exceeds 200KB or is unpublished`,
      );
    }
  }
});

test("keeps logo style system prompts out of the public prompt library", () => {
  const logoStyles = getLogoStylePrompts();
  const logoStyleSlugs = logoStyles.map((style) => style.slug);
  const publicPromptSlugs = new Set(prompts.map((prompt) => prompt.slug));

  assert.ok(logoStyleSlugs.length >= 6);
  assert.equal(
    logoStyles.every((style) => style.prompt.includes("logo")),
    true,
  );
  assert.equal(
    logoStyles.every((style) => !style.thumbnail.includes("social-ad-variant-board")),
    true,
  );
  for (const slug of logoStyleSlugs) {
    assert.equal(publicPromptSlugs.has(slug), false);
  }
});

test("keeps watermark cleanup prompt internal and automatic", () => {
  const watermarkPage = toolPages.find((page) => page.slug === "ai-watermark-remover");
  const internalPrompts = getInternalToolPrompts("ai-watermark-remover");
  const publicPromptSlugs = new Set(prompts.map((prompt) => prompt.slug));

  assert.deepEqual(watermarkPage?.promptPresetIds, ["automatic-watermark-cleanup"]);
  assert.deepEqual(
    internalPrompts.map((prompt) => prompt.slug),
    ["automatic-watermark-cleanup"],
  );
  assert.equal(publicPromptSlugs.has("automatic-watermark-cleanup"), false);
  assert.equal(publicPromptSlugs.has("diagonal-dashboard-watermark-cleanup"), false);
  assert.equal(publicPromptSlugs.has("ai-generated-badge-cleanup"), false);
  assert.equal(publicPromptSlugs.has("preview-export-watermark-cleanup"), false);
});
