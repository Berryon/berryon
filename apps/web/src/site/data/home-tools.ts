import type { MarketingLocale } from "../lib/i18n";
import { cartoonStylePages } from "./cartoon-style-pages";
import { gpt25Asset, gpt25Examples } from "./gpt-image-25";
import { beforeAfterAssets, beforeAfterCopy, beforeAfterRoute } from "./locales/before-after";
import { gpt25Copy } from "./locales/gpt-image-25";
import { homeCapabilitiesCopy } from "./locales/home-capabilities";
import { logoExamples } from "./logo-styles";
import { styleCollection } from "./style-collection";
import { getToolPageExampleSection, getToolPageGallerySection } from "./tool-page-examples";
import { getLocalizedToolPages } from "./tools";

type HomeTool = { label: string; href: string; body: string };

export function getHomeSupportingTools(locale: MarketingLocale, featured: readonly HomeTool[]) {
  const tools = [
    ...featured,
    {
      label: beforeAfterCopy[locale].title,
      href: beforeAfterRoute,
      body: beforeAfterCopy[locale].shortDescription,
    },
    ...getLocalizedToolPages(locale)
      .filter((page) => page.slug !== "photo-to-cartoon")
      .map((page) => ({
        label: page.title,
        href: page.route,
        body: page.description,
      })),
    ...cartoonStylePages.map((page) => ({
      label: page.copy[locale].title,
      href: page.route,
      body: page.copy[locale].body,
    })),
    {
      label: {
        en: "Sketch to Image",
        "zh-CN": "草图生成图片",
        ja: "スケッチから画像生成",
        ko: "스케치 이미지 생성",
      }[locale],
      href: "/sketch-to-image",
      body: gpt25Copy[locale].sketch.description,
    },
  ];
  return tools.filter((tool, index) => tools.findIndex(({ href }) => href === tool.href) === index);
}

export function getHomeToolPreview(href: string) {
  const capability = homeCapabilitiesCopy.en.sections.find((section) => section.href === href);
  if (capability?.visual.kind === "pair") {
    return { beforeSrc: capability.visual.leftSrc, afterSrc: capability.visual.rightSrc };
  }
  if (capability?.visual.kind === "slider") {
    return { beforeSrc: capability.visual.beforeSrc, afterSrc: capability.visual.afterSrc };
  }
  if (href === "/ai-age-filter") {
    return {
      beforeSrc: "/ai-age-filter/portrait-source.webp",
      afterSrc: "/ai-age-filter/portrait-older.webp",
    };
  }
  if (href === "/seamless-texture-generator") {
    return { afterSrc: "/seamless-texture-generator/iridescent-woven-fabric.webp" };
  }
  if (href === "/normal-map-generator") {
    return {
      beforeSrc: "/normal-map-generator/weathered-stone-source.webp",
      afterSrc: "/normal-map-generator/weathered-stone-normal.webp",
    };
  }
  if (href === beforeAfterRoute)
    return { beforeSrc: beforeAfterAssets.before, afterSrc: beforeAfterAssets.after };
  if (href === "/ai-logo-generator") {
    return { afterSrc: `/logo-generator/${logoExamples[0].id}-thumb.webp` };
  }
  if (href === "/sketch-to-image") {
    const example = gpt25Examples[0];
    return { beforeSrc: gpt25Asset(example.before), afterSrc: gpt25Asset(example.after) };
  }
  const style = styleCollection.find((item) => item.route === href);
  if (style) return style;
  const slug = href.slice(1);
  const comparison = getToolPageExampleSection(slug, "en")?.examples[0];
  if (comparison) return comparison;
  const gallery = getToolPageGallerySection(slug, "en")?.examples;
  const example = gallery?.find((item) => item.src.includes("courier-robot")) ?? gallery?.[0];
  if (example) return { afterSrc: example.src };
  throw new Error(`Missing home tool preview: ${href}`);
}
