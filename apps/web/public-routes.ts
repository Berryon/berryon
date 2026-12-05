import { blogPosts } from "./marketing/data/blog/posts";
import { browserImageToolPages } from "./marketing/data/browser-image-tools";
import { designStyleCollection } from "./marketing/data/design-style-collection";
import { newModelPageSlugs } from "./marketing/data/model-routes";
import type { MarketingLocale } from "./marketing/lib/i18n";

export const LOCALIZED_PUBLIC_LOCALES = ["zh-CN", "ja", "ko"] as const;

export const publicPreviewPaths = [
  "/ai-thumbnail-generator",
  ...LOCALIZED_PUBLIC_LOCALES.map((locale) => `/${locale}/ai-thumbnail-generator`),
];

/** Prerendered public URLs that stay reachable and must stay out of the sitemap. */
export const publicNoindexPaths = [
  ...publicPreviewPaths,
  "/photo-to-cartoon",
  ...LOCALIZED_PUBLIC_LOCALES.map((locale) => `/${locale}/photo-to-cartoon`),
];

export const publicRouteEntries = [
  {
    id: "ai-future-art-generator",
    path: "ai-future-art-generator",
    module: "pages/public/future-art.tsx",
  },
  ...designStyleCollection.map((style) => ({
    id: style.route.slice(1),
    path: style.route.slice(1),
    module:
      style.kind === "local" ? "pages/public/design-tool.tsx" : "pages/public/design-style.tsx",
  })),
  {
    id: "grok-imagine-video",
    path: "grok-imagine-video",
    module: "pages/public/grok-imagine-video.tsx",
  },
  {
    id: "kling-4-0",
    path: "kling-4-0",
    module: "pages/public/kling-4-0.tsx",
  },
  {
    id: "kling-image-4-0-long-image",
    path: "kling-image-4-0-long-image",
    module: "pages/public/kling-image-4-0-long-image.tsx",
    locales: ["zh-CN"],
  },
  {
    id: "magi-2",
    path: "magi-2",
    module: "pages/public/magi-2.tsx",
  },
  {
    id: "minimax-h3",
    path: "minimax-h3",
    module: "pages/public/minimax-h3.tsx",
  },
  {
    id: "sora-alternative",
    path: "sora-alternative",
    module: "pages/public/sora-alternative.tsx",
    locales: ["zh-CN"],
  },
  {
    id: "ai-video-generator",
    path: "ai-video-generator",
    module: "pages/public/ai-video-generator.tsx",
    locales: ["zh-CN"],
  },
  {
    id: "ai-film-generator",
    path: "ai-film-generator",
    module: "pages/public/ai-film-generator.tsx",
    locales: ["zh-CN"],
  },
  {
    id: "ai-movie-trailer-generator",
    path: "ai-movie-trailer-generator",
    module: "pages/public/ai-movie-trailer-generator.tsx",
    locales: ["zh-CN"],
  },
  {
    id: "seedance-2-5",
    path: "seedance-2-5",
    module: "pages/public/seedance-25.tsx",
    locales: ["zh-CN"],
  },
  {
    id: "seedance-2-5-flash",
    path: "seedance-2-5-flash",
    module: "pages/public/seedance-25-flash.tsx",
  },
  {
    id: "seedance-2-5-flash-vs-2-5",
    path: "seedance-2-5-flash-vs-2-5",
    module: "pages/public/seedance-2-5-flash-comparison.tsx",
    locales: ["zh-CN"],
  },
  {
    id: "seedance-2-5-vs-2-0",
    path: "seedance-2-5-vs-2-0",
    module: "pages/public/seedance-comparison.tsx",
    locales: ["zh-CN"],
  },
  {
    id: "ai-motion-graphics-generator",
    path: "ai-motion-graphics-generator",
    module: "pages/public/ai-motion-graphics-generator.tsx",
  },
  {
    id: "megastructure",
    path: "megastructure",
    module: "pages/public/megastructure.tsx",
  },
  {
    id: "ai-megastructure-video",
    path: "ai-megastructure-video",
    module: "pages/public/ai-megastructure-video.tsx",
  },
  {
    id: "megalophobia-pictures",
    path: "megalophobia-pictures",
    module: "pages/public/megalophobia-pictures.tsx",
  },
  {
    id: "hotel-lobby-ai",
    path: "hotel-lobby-ai",
    module: "pages/public/hotel-lobby-ai.tsx",
    locales: [],
  },
  {
    id: "ai-thumbnail-generator",
    path: "ai-thumbnail-generator",
    module: "pages/public/ai-thumbnail-generator.tsx",
  },
  {
    id: "image-to-prompt",
    path: "image-to-prompt",
    module: "pages/public/image-to-prompt.tsx",
  },
  {
    id: "seamless-texture-generator",
    path: "seamless-texture-generator",
    module: "pages/public/seamless-texture-generator.tsx",
  },
  {
    id: "normal-map-generator",
    path: "normal-map-generator",
    module: "pages/public/normal-map-generator.tsx",
  },
  ...newModelPageSlugs
    .filter((slug) => slug !== "seedream-5-pro" && slug !== "seedream-5-lite")
    .map((slug) => ({
      id: slug,
      path: slug,
      module: "pages/public/model-introduction.tsx" as const,
    })),
  { id: "gpt-image-2-5", path: "gpt-image-2-5", module: "pages/public/gpt-image-25.tsx" },
  { id: "sketch-to-image", path: "sketch-to-image", module: "pages/public/gpt-image-25.tsx" },
  {
    id: "gpt-image-2-6",
    path: "gpt-image-2-6",
    module: "pages/public/gpt-image-2-6.tsx",
    locales: [],
  },
  {
    id: "ai-love-story-video",
    path: "ai-love-story-video",
    module: "pages/public/ai-love-story-video.tsx",
    locales: [],
  },
  {
    id: "ai-avatar-video",
    path: "ai-avatar-video",
    module: "pages/public/ai-avatar-video.tsx",
    locales: [],
  },
  {
    id: "ai-image-models-for-fashion",
    path: "ai-image-models-for-fashion",
    module: "pages/public/ai-image-models-for-fashion.tsx",
    locales: [],
  },
  {
    id: "liminal-ai-alternative",
    path: "liminal-ai-alternative",
    module: "pages/public/liminal-ai-alternative.tsx",
    locales: [],
  },
  {
    id: "blog",
    path: "blog",
    module: "pages/public/blog.tsx",
    locales: [],
  },
  ...blogPosts.map((post) => ({
    id: `blog-${post.slug}`,
    path: `blog/${post.slug}`,
    module: "pages/public/blog-article.tsx" as const,
    locales: [] as MarketingLocale[],
  })),
  {
    id: "photo-to-crayon",
    path: "photo-to-crayon",
    module: "pages/public/photo-to-crayon.tsx",
  },
  {
    id: "photo-to-illustration",
    path: "photo-to-illustration",
    module: "pages/public/photo-to-illustration.tsx",
  },
  {
    id: "photo-to-oil-painting",
    path: "photo-to-oil-painting",
    module: "pages/public/photo-to-oil-painting.tsx",
  },
  { id: "home", path: "", module: "pages/public/home.tsx" },
  {
    id: "skincare-packaging-design",
    path: "guides/skincare-packaging-design",
    module: "pages/public/skincare-packaging-design.tsx",
    locales: [],
  },
  { id: "tools", path: "tools", module: "pages/public/tools.tsx" },
  { id: "styles", path: "styles", module: "pages/public/styles.tsx" },
  {
    id: "ai-background-remover",
    path: "ai-background-remover",
    module: "pages/public/ai-background-remover.tsx",
  },
  {
    id: "ai-age-filter",
    path: "ai-age-filter",
    module: "pages/public/ai-age-filter.tsx",
  },
  {
    id: "bald-filter",
    path: "bald-filter",
    module: "pages/public/bald-filter.tsx",
  },
  {
    id: "buzz-cut-filter",
    path: "buzz-cut-filter",
    module: "pages/public/buzz-cut-filter.tsx",
  },
  {
    id: "ai-hair-color-changer",
    path: "ai-hair-color-changer",
    module: "pages/public/ai-hair-color-changer.tsx",
  },
  {
    id: "ai-product-photography",
    path: "ai-product-photography",
    module: "pages/public/ai-product-photography.tsx",
  },
  {
    id: "photo-restoration",
    path: "photo-restoration",
    module: "pages/public/photo-restoration.tsx",
  },
  {
    id: "ai-character-sheet-generator",
    path: "ai-character-sheet-generator",
    module: "pages/public/character-sheet-generator.tsx",
  },
  {
    id: "ai-image-upscaler",
    path: "ai-image-upscaler",
    module: "pages/public/ai-image-upscaler.tsx",
  },
  {
    id: "ai-logo-generator",
    path: "ai-logo-generator",
    module: "pages/public/ai-logo-generator.tsx",
  },
  {
    id: "ai-watermark-remover",
    path: "ai-watermark-remover",
    module: "pages/public/ai-watermark-remover.tsx",
  },
  {
    id: "ai-risograph-generator",
    path: "ai-risograph-generator",
    module: "pages/public/ai-risograph-generator.tsx",
  },
  {
    id: "ai-cyanotype-generator",
    path: "ai-cyanotype-generator",
    module: "pages/public/ai-cyanotype-generator.tsx",
  },
  {
    id: "ai-stipple-generator",
    path: "ai-stipple-generator",
    module: "pages/public/ai-stipple-generator.tsx",
  },
  {
    id: "ai-woodcut-generator",
    path: "ai-woodcut-generator",
    module: "pages/public/ai-woodcut-generator.tsx",
  },
  {
    id: "ai-etching-generator",
    path: "ai-etching-generator",
    module: "pages/public/ai-etching-generator.tsx",
  },
  {
    id: "ai-linocut-generator",
    path: "ai-linocut-generator",
    module: "pages/public/ai-linocut-generator.tsx",
  },
  {
    id: "ai-silkscreen-generator",
    path: "ai-silkscreen-generator",
    module: "pages/public/ai-silkscreen-generator.tsx",
  },
  {
    id: "retro-geometric-poster-maker",
    path: "retro-geometric-poster-maker",
    module: "pages/public/retro-geometric-poster-maker.tsx",
  },
  {
    id: "big-head-photo-maker",
    path: "big-head-photo-maker",
    module: "pages/public/big-head-photo-maker.tsx",
  },
  {
    id: "ai-vintage-poster-maker",
    path: "ai-vintage-poster-maker",
    module: "pages/public/ai-vintage-poster-maker.tsx",
  },
  {
    id: "ai-80s-style",
    path: "ai-80s-style",
    module: "pages/public/ai-80s-style.tsx",
  },
  { id: "changelog", path: "changelog", module: "pages/public/changelog.tsx" },
  {
    id: "clumsy-scribble-generator",
    path: "clumsy-scribble-generator",
    module: "pages/public/clumsy-scribble-generator.tsx",
  },
  {
    id: "cut-paper-collage-maker",
    path: "cut-paper-collage-maker",
    module: "pages/public/cut-paper-collage-maker.tsx",
  },
  { id: "gpt-image-2", path: "gpt-image-2", module: "pages/public/gpt-image-2.tsx" },
  { id: "image-tools", path: "image-tools", module: "pages/public/image-tools.tsx" },
  {
    id: "social-media-image-resizer",
    path: "social-media-image-resizer",
    module: "pages/public/social-media-image-resizer.tsx",
  },
  {
    id: "before-after-image-maker",
    path: "before-after-image-maker",
    module: "pages/public/before-after-image-maker.tsx",
  },
  {
    id: "image-layer-separator",
    path: "image-layer-separator",
    module: "pages/public/layerize.tsx",
  },
  {
    id: "nano-banana-2",
    path: "nano-banana-2",
    module: "pages/public/nano-banana-2.tsx",
  },
  {
    id: "seedream-5-lite",
    path: "seedream-5-lite",
    module: "pages/public/seedream-5-lite.tsx",
  },
  {
    id: "seedream-5-pro",
    path: "seedream-5-pro",
    module: "pages/public/seedream-5-pro.tsx",
  },
  {
    id: "seedream-5-5",
    path: "seedream-5-5",
    module: "pages/public/model-page.tsx",
  },
  {
    id: "kling-image-4-0",
    path: "kling-image-4-0",
    module: "pages/public/model-page.tsx",
  },
  {
    id: "photo-to-cartoon",
    path: "photo-to-cartoon",
    module: "pages/public/photo-to-cartoon.tsx",
  },
  {
    id: "photo-to-anime",
    path: "photo-to-anime",
    module: "pages/public/photo-to-anime.tsx",
  },
  {
    id: "photo-to-comic",
    path: "photo-to-comic",
    module: "pages/public/photo-to-comic.tsx",
  },
  {
    id: "ai-claymation-filter",
    path: "ai-claymation-filter",
    module: "pages/public/ai-claymation-filter.tsx",
  },
  { id: "pricing", path: "pricing", module: "pages/public/pricing.tsx" },
  { id: "privacy", path: "privacy", module: "pages/public/legal-document.tsx" },
  { id: "prompts", path: "prompts", module: "pages/public/prompt-library.tsx" },
  {
    id: "seedance-2-0",
    path: "seedance-2-0",
    module: "pages/public/model-page.tsx",
  },
  {
    id: "bria-ad-delayer",
    path: "bria-ad-delayer",
    module: "pages/public/bria-ad-delayer.tsx",
  },
  {
    id: "seedream-5-pro-layerize",
    path: "seedream-5-pro-layerize",
    module: "pages/public/layerize.tsx",
  },
  { id: "terms", path: "terms", module: "pages/public/legal-document.tsx" },
  ...browserImageToolPages.map((page) => ({
    id: page.id,
    path: page.route.slice(1),
    module: "pages/public/browser-image-tool.tsx",
  })),
  {
    id: "angry-dance-filter",
    path: "angry-dance-filter",
    module: "pages/public/angry-dance-filter.tsx",
    locales: [],
  },
  {
    id: "ai-dance-generator",
    path: "ai-dance-generator",
    module: "pages/public/ai-dance-generator.tsx",
    locales: [],
  },
  {
    id: "ai-christmas-video",
    path: "ai-christmas-video",
    module: "pages/public/ai-christmas-video.tsx",
    locales: [],
  },
  {
    id: "animate-old-photos",
    path: "animate-old-photos",
    module: "pages/public/animate-old-photos.tsx",
    locales: [],
  },
  {
    id: "image-to-image",
    path: "image-to-image",
    module: "pages/public/image-to-image.tsx",
    locales: ["zh-CN"],
  },
  {
    id: "santa-caught-on-camera",
    path: "santa-caught-on-camera",
    module: "pages/public/santa-caught-on-camera.tsx",
    locales: [],
  },
  {
    id: "compare-pricing",
    path: "compare-pricing",
    module: "pages/compare-pricing.tsx",
    locales: ["zh-CN"],
  },
  {
    id: "enterprise",
    path: "enterprise",
    module: "pages/enterprise.tsx",
    locales: ["zh-CN"],
  },
] as const;

export const publicPrerenderPaths = [
  ...publicRouteEntries.map(({ path }) => (path ? `/${path}` : "/")),
  "/gpt-image-2-vs-nano-banana-2",
  "/guides/canvas",
  "/zh-CN/gpt-image-2-vs-nano-banana-2",
  "/zh-CN/guides/canvas",
  ...LOCALIZED_PUBLIC_LOCALES.flatMap((locale) =>
    publicRouteEntries
      .filter(
        (entry) =>
          !("locales" in entry) || (entry.locales?.some((value) => value === locale) ?? true),
      )
      .map(({ path }) => (path ? `/${locale}/${path}` : `/${locale}`)),
  ),
];
