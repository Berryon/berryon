import type { MarketingLocale } from "../lib/i18n";

export const TOOL_CATEGORIES = ["edit", "style", "design"] as const;
export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const toolCategoryCopy: Record<MarketingLocale, Record<ToolCategory, string>> = {
  en: { edit: "Edit images", style: "Style photos", design: "Make designs" },
  "zh-CN": { edit: "处理图片", style: "给照片换画风", design: "制作设计" },
  ja: { edit: "画像を編集", style: "写真の画風を変える", design: "デザインを作る" },
  ko: { edit: "이미지 편집", style: "사진 스타일 바꾸기", design: "디자인 만들기" },
};

const styleRoutes = new Set([
  "/ai-future-art-generator",
  "/retro-duotone-print",
  "/swiss-experimental-grid",
  "/afro-boho-pattern",
  "/liquid-glassmorphism",
  "/retro-geometric-poster-maker",
  "/big-head-photo-maker",
  "/styles",
  "/ascii-art-generator",
  "/image-dithering",
  "/ai-dreamcore-generator",
  "/ai-fauvism-generator",
  "/ai-christmas-photo",
  "/ai-candy-cane-photo",
  "/photo-to-crayon",
  "/photo-to-illustration",
  "/photo-to-oil-painting",
  "/photo-to-cartoon",
  "/photo-to-anime",
  "/photo-to-comic",
  "/ai-claymation-filter",
  "/ai-age-filter",
  "/bald-filter",
  "/buzz-cut-filter",
  "/ai-hair-color-changer",
  "/clumsy-scribble-generator",
  "/ai-risograph-generator",
  "/ai-cyanotype-generator",
  "/ai-stipple-generator",
  "/ai-woodcut-generator",
  "/ai-etching-generator",
  "/ai-linocut-generator",
  "/ai-silkscreen-generator",
  "/cut-paper-collage-maker",
  "/ai-80s-style",
]);

const designRoutes = new Set([
  "/nano-banana-2-1",
  "/swiss-poster-maker",
  "/brutalist-poster-maker",
  "/ai-vintage-poster-maker",
  "/megastructure",
  "/ai-megastructure-video",
  "/megalophobia-pictures",
  "/ai-logo-generator",
  "/ai-motion-graphics-generator",
  "/ai-video-generator",
  "/ai-film-generator",
  "/ai-movie-trailer-generator",
  "/ai-thumbnail-generator",
  "/ai-character-sheet-generator",
  "/sketch-to-image",
  "/seamless-texture-generator",
  "/favicon-generator",
  "/sprite-sheet-maker",
  "/social-media-image-resizer",
]);

export function getToolCategory(route: string): ToolCategory {
  if (styleRoutes.has(route)) return "style";
  if (designRoutes.has(route)) return "design";
  return "edit";
}
