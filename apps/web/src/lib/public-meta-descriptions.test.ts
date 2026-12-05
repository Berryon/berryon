import assert from "node:assert/strict";
import test from "node:test";
import { blogPosts } from "../../marketing/data/blog/posts";
import { browserImageToolPages } from "../../marketing/data/browser-image-tools";
import { canvasGuide } from "../../marketing/data/canvas-guide";
import { canvasGuideEn } from "../../marketing/data/canvas-guide.en";
import { cartoonStylePages } from "../../marketing/data/cartoon-style-pages";
import { designToolCopy } from "../../marketing/data/design-tools";
import { imageToPromptCopy } from "../../marketing/data/image-to-prompt";
import { getLegalDocument } from "../../marketing/data/legal";
import { getAiMegastructureVideoCopy } from "../../marketing/data/locales/ai-megastructure-video";
import { beforeAfterCopy } from "../../marketing/data/locales/before-after";
import { enGptImage2VsNanoBanana2Copy } from "../../marketing/data/locales/gpt-image-2-vs-nano-banana-2.en";
import { gpt25Copy } from "../../marketing/data/locales/gpt-image-25";
import { getKlingLongImageCopy } from "../../marketing/data/locales/kling-image-4-0-long-image";
import { getMegalophobiaPicturesCopy } from "../../marketing/data/locales/megalophobia-pictures";
import { normalMapCopy } from "../../marketing/data/locales/normal-map";
import { pageCopy } from "../../marketing/data/locales/pages";
import { getSeedanceComparisonCopy } from "../../marketing/data/locales/seedance-comparison";
import { toolDiscoveryCopy } from "../../marketing/data/locales/tool-discovery";
import { getVideoIntentCopy } from "../../marketing/data/locales/video-intent-pages";
import { modelProfiles } from "../../marketing/data/model-profiles";
import { getLocalizedModelPages } from "../../marketing/data/models";
import { getSeamlessTextureToolPage } from "../../marketing/data/seamless-texture-generator";
import { getLocalizedToolPages } from "../../marketing/data/tools";
import { MARKETING_LOCALES, type MarketingLocale } from "../../marketing/lib/i18n";
import { meta as fashionModelsMeta } from "../pages/public/ai-image-models-for-fashion";
import { meta as animateOldPhotosMeta } from "../pages/public/animate-old-photos";
import { meta as liminalAlternativeMeta } from "../pages/public/liminal-ai-alternative";

function assertDescriptionBounds(locale: MarketingLocale, route: string, description: string) {
  const min = locale === "en" ? 100 : 55;
  const max = 160;
  assert.ok(
    description.length >= min && description.length <= max,
    `${locale} ${route} meta description length ${description.length} out of [${min}, ${max}]: ${description}`,
  );
}

function getMetaDescription(metaFn: typeof fashionModelsMeta, pathname: string): string {
  const entries = metaFn({ location: { pathname } } as Parameters<typeof metaFn>[0]) ?? [];
  const item = entries.find((entry) => "name" in entry && entry.name === "description");
  return item && "content" in item ? String(item.content) : "";
}

test("public marketing data stays within SERP meta description bounds across all locales", () => {
  for (const locale of MARKETING_LOCALES) {
    assertDescriptionBounds(locale, "/tools", toolDiscoveryCopy[locale].seoDescription);
    assertDescriptionBounds(locale, "/image-to-prompt", imageToPromptCopy[locale].seoDescription);
    assertDescriptionBounds(locale, "/normal-map-generator", normalMapCopy[locale].description);
    assertDescriptionBounds(
      locale,
      "/before-after-image-maker",
      beforeAfterCopy[locale].description,
    );
    assertDescriptionBounds(
      locale,
      "/seamless-texture-generator",
      getSeamlessTextureToolPage(locale).seo.description,
    );
    assertDescriptionBounds(locale, "/gpt-image-2-5", gpt25Copy[locale].model.description);
    assertDescriptionBounds(locale, "/sketch-to-image", gpt25Copy[locale].sketch.description);
    assertDescriptionBounds(locale, "/pricing", pageCopy[locale].pricing.seo.description);
    assertDescriptionBounds(locale, "/changelog", pageCopy[locale].changelog.seo.description);
    assertDescriptionBounds(locale, "/privacy", getLegalDocument("privacy", locale).description);
    assertDescriptionBounds(locale, "/terms", getLegalDocument("terms", locale).description);
    assertDescriptionBounds(
      locale,
      "/ai-megastructure-video",
      getAiMegastructureVideoCopy(locale).description,
    );
    assertDescriptionBounds(
      locale,
      "/megalophobia-pictures",
      getMegalophobiaPicturesCopy(locale).description,
    );

    for (const [key, page] of Object.entries(designToolCopy[locale].pages)) {
      assertDescriptionBounds(locale, `design:${key}`, page.seoDescription);
    }
    for (const page of cartoonStylePages) {
      assertDescriptionBounds(locale, page.route, page.copy[locale].seoDescription);
    }
    for (const page of getLocalizedToolPages(locale)) {
      if (page.slug === "photo-to-cartoon") continue;
      assertDescriptionBounds(locale, page.route, page.seo.description);
    }
    for (const page of getLocalizedModelPages(locale)) {
      assertDescriptionBounds(locale, page.route, page.seo.description);
    }
    for (const profile of modelProfiles) {
      const copy = profile.copy[locale];
      assertDescriptionBounds(locale, `/${profile.slug}`, copy.seoDescription ?? copy.summary);
    }
  }

  for (const page of browserImageToolPages) {
    assertDescriptionBounds("en", page.route, page.seo.description);
  }
  for (const post of blogPosts) {
    assertDescriptionBounds("en", `/blog/${post.slug}`, post.description);
  }
  assertDescriptionBounds("en", "/guides/canvas", canvasGuideEn.meta.description);
  assertDescriptionBounds("zh-CN", "/guides/canvas", canvasGuide.meta.description);
  assertDescriptionBounds(
    "en",
    "/gpt-image-2-vs-nano-banana-2",
    enGptImage2VsNanoBanana2Copy.seoDescription,
  );
  assertDescriptionBounds(
    "en",
    "/ai-image-models-for-fashion",
    getMetaDescription(fashionModelsMeta, "/ai-image-models-for-fashion"),
  );
  assertDescriptionBounds(
    "en",
    "/animate-old-photos",
    getMetaDescription(animateOldPhotosMeta, "/animate-old-photos"),
  );
  assertDescriptionBounds(
    "en",
    "/liminal-ai-alternative",
    getMetaDescription(liminalAlternativeMeta, "/liminal-ai-alternative"),
  );
  for (const locale of ["en", "zh-CN"] as const) {
    assertDescriptionBounds(
      locale,
      "/kling-image-4-0-long-image",
      getKlingLongImageCopy(locale).description,
    );
    assertDescriptionBounds(
      locale,
      "/seedance-2-5-vs-2-0",
      getSeedanceComparisonCopy(locale).description,
    );
    for (const id of ["generator", "film", "trailer"] as const) {
      assertDescriptionBounds(
        locale,
        `video-intent:${id}`,
        getVideoIntentCopy(id, locale).description,
      );
    }
  }
});
