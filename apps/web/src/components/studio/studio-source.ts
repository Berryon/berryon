import { getFooterNavigation } from "@/site/data/navigation";
import { getStudioTemplate } from "./studio-extension";
import type { StudioLocale } from "./studio-models";

const MODEL_PAGE_SLUGS = new Set([
  "model-generator",
  "gpt-image-2",
  "gpt-image-2-5",
  "nano-banana-2",
  "nano-banana-3",
  "kling-image-4-0",
  "seedream-5-lite",
  "seedream-5-pro",
  "seedream-5-5",
]);

const TOOL_NAMES: Readonly<Record<string, Record<StudioLocale, string>>> = {
  "ai-image-upscaler": { "zh-CN": "高清放大", en: "Upscale" },
  "ai-background-remover": { "zh-CN": "去背景", en: "Remove background" },
  "ai-background-changer": { "zh-CN": "换背景", en: "Change background" },
  "ai-watermark-remover": { "zh-CN": "去水印", en: "Remove watermark" },
  "ai-thumbnail-generator": { "zh-CN": "封面图生成器", en: "Thumbnail Generator" },
  "photo-to-cartoon": { "zh-CN": "照片转卡通", en: "Photo to Cartoon" },
  "game-camera": { "zh-CN": "游戏相机", en: "Game Camera" },
};

const LAYER_SEPARATOR_SLUGS = new Set(["seedream-5-pro-layerize", "bria-ad-delayer"]);

const pageNamesByLocale = new Map<StudioLocale, ReadonlyMap<string, string>>();

function pageNames(locale: StudioLocale): ReadonlyMap<string, string> {
  let names = pageNamesByLocale.get(locale);
  if (!names) {
    names = new Map(
      getFooterNavigation(locale).flatMap((group) =>
        group.links.map((link): [string, string] => [link.href.replace(/^\//, ""), link.label]),
      ),
    );
    pageNamesByLocale.set(locale, names);
  }
  return names;
}

export function resolveStudioSourceName(
  toolSlug: string | null | undefined,
  locale: StudioLocale,
): string | null {
  if (!toolSlug || MODEL_PAGE_SLUGS.has(toolSlug)) return null;
  const template = getStudioTemplate(toolSlug);
  if (template) return template.title[locale];
  if (Object.hasOwn(TOOL_NAMES, toolSlug)) return TOOL_NAMES[toolSlug][locale];
  return (
    pageNames(locale).get(
      LAYER_SEPARATOR_SLUGS.has(toolSlug) ? "image-layer-separator" : toolSlug,
    ) ?? null
  );
}

export function resolveStudioOriginTitle(
  toolSlug: string | null | undefined,
  taskType: string,
  locale: StudioLocale,
): string {
  const name = resolveStudioSourceName(toolSlug, locale);
  if (name) return name;
  if (taskType === "video_generate") return locale === "zh-CN" ? "视频创作" : "Video Creation";
  return locale === "zh-CN" ? "图片创作" : "Image Creation";
}
