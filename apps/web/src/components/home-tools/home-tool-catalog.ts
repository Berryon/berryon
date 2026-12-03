import type { BrowserImageToolId } from "../../../marketing/data/browser-image-tools";

export type HomeToolSlug =
  | "ai-background-remover"
  | "ai-background-changer"
  | "ai-image-upscaler"
  | "ai-watermark-remover"
  | "social-media-image-resizer"
  | "image-resizer"
  | "batch-image-cropper"
  | "image-compressor"
  | "before-after-image-maker"
  | "image-converter";

export type LocalBrowserToolSlug =
  | "image-resizer"
  | "batch-image-cropper"
  | "image-compressor"
  | "image-converter";

export type HomeToolEngine =
  | "fixed-operation"
  | "marketing-runner"
  | "social-packs"
  | "before-after"
  | "browser-image";

export type HomeToolCardVisual =
  | {
      kind: "split";
      beforeSrc: string;
      afterSrc: string;
      cutout?: boolean;
    }
  | {
      kind: "photo-badge";
      src: string;
      badge: string;
    };

export type HomeToolExampleItem = {
  id: string;
  beforeSrc: string;
  afterSrc: string;
  sampleFileName: string;
  cutout?: boolean;
  title: { en: string; "zh-CN": string };
  note: { en: string; "zh-CN": string };
};

export type HomeToolCatalogItem = {
  slug: HomeToolSlug;
  kind: "ai" | "local";
  engine: HomeToolEngine;
  browserToolId?: BrowserImageToolId;
  cutout?: boolean;
  cardVisual: HomeToolCardVisual;
  sampleSrc: string;
  sampleFileName: string;
  examples?: readonly HomeToolExampleItem[];
  proofSrc?: string;
};

export const HOME_TOOL_CATALOG: readonly HomeToolCatalogItem[] = [
  {
    slug: "ai-background-remover",
    kind: "ai",
    engine: "fixed-operation",
    cutout: true,
    cardVisual: {
      kind: "split",
      beforeSrc: "/ai-background-remover/samoyed-fur-original.webp",
      afterSrc: "/ai-background-remover/samoyed-fur-cutout.webp",
      cutout: true,
    },
    sampleSrc: "/ai-background-remover/samoyed-fur-original.webp",
    sampleFileName: "samoyed-sample.webp",
    examples: [
      {
        id: "samoyed",
        beforeSrc: "/ai-background-remover/samoyed-fur-original.webp",
        afterSrc: "/ai-background-remover/samoyed-fur-cutout.webp",
        sampleFileName: "samoyed-sample.webp",
        cutout: true,
        title: { en: "Pet fur", "zh-CN": "毛发边缘" },
        note: {
          en: "Keeps fine backlit fur intact on a clean transparent PNG.",
          "zh-CN": "完整保留逆光绒毛细节，直接导出透明底 PNG。",
        },
      },
      {
        id: "hair",
        beforeSrc: "/ai-background-remover/curly-hair-portrait-original.webp",
        afterSrc: "/ai-background-remover/curly-hair-portrait-cutout.webp",
        sampleFileName: "portrait-hair-sample.webp",
        cutout: true,
        title: { en: "Flyaway hair", "zh-CN": "人像碎发" },
        note: {
          en: "Separates curly hair strands cleanly from busy backgrounds.",
          "zh-CN": "从杂乱背景中干净抠出飞散卷发，不留生硬白边。",
        },
      },
      {
        id: "glass",
        beforeSrc: "/ai-background-remover/iced-latte-glass-original.webp",
        afterSrc: "/ai-background-remover/iced-latte-glass-cutout.webp",
        sampleFileName: "iced-latte-sample.webp",
        cutout: true,
        title: { en: "Glass & ice", "zh-CN": "透明玻璃" },
        note: {
          en: "Preserves clear glass walls, ice cubes, and straw edges.",
          "zh-CN": "透明杯壁、冰块与吸管轮廓清晰可读。",
        },
      },
    ],
  },
  {
    slug: "ai-background-changer",
    kind: "ai",
    engine: "marketing-runner",
    cardVisual: {
      kind: "split",
      beforeSrc: "/ai-product-photography/source-01.webp",
      afterSrc: "/ai-product-photography/result-01-lifestyle.webp",
    },
    sampleSrc: "/ai-product-photography/source-01.webp",
    sampleFileName: "serum-bottle-sample.webp",
    examples: [
      {
        id: "lifestyle",
        beforeSrc: "/ai-product-photography/source-01.webp",
        afterSrc: "/ai-product-photography/result-01-lifestyle.webp",
        sampleFileName: "serum-bottle-sample.webp",
        title: { en: "Sunlit stone", "zh-CN": "暖光石材场景" },
        note: {
          en: "Moves a phone snapshot onto sunlit travertine with natural shadows.",
          "zh-CN": "把随手拍商品放到暖光洞石台面，自动补全真实光影。",
        },
      },
      {
        id: "studio-white",
        beforeSrc: "/ai-product-photography/source-01.webp",
        afterSrc: "/ai-product-photography/result-01.webp",
        sampleFileName: "serum-bottle-sample.webp",
        title: { en: "Studio backdrop", "zh-CN": "电商棚拍底" },
        note: {
          en: "Clears countertop clutter while keeping label text and bottle shape.",
          "zh-CN": "去掉台面杂物，保留瓶身比例与包装文字细节。",
        },
      },
      {
        id: "tumbler",
        beforeSrc: "/ai-product-photography/source-02.webp",
        afterSrc: "/ai-product-photography/result-02.webp",
        sampleFileName: "coffee-tumbler-sample.webp",
        title: { en: "Product restage", "zh-CN": "桌面重拍" },
        note: {
          en: "Removes desk cables and laptop edges for a clean commercial shot.",
          "zh-CN": "一键替换杂乱办公桌背景，直接出商业展示图。",
        },
      },
    ],
  },
  {
    slug: "ai-image-upscaler",
    kind: "ai",
    engine: "fixed-operation",
    cardVisual: {
      kind: "split",
      beforeSrc: "/home-capabilities/upscale-before.webp",
      afterSrc: "/home-capabilities/upscale-after.webp",
    },
    sampleSrc: "/home-capabilities/upscale-before.webp",
    sampleFileName: "candle-lowres-sample.webp",
    examples: [
      {
        id: "candle",
        beforeSrc: "/home-capabilities/upscale-before.webp",
        afterSrc: "/home-capabilities/upscale-after.webp",
        sampleFileName: "candle-lowres-sample.webp",
        title: { en: "Product detail", "zh-CN": "商品细节增强" },
        note: {
          en: "Restores glass ribs, paper grain, and crisp label edges at 2× or 4×.",
          "zh-CN": "把低清商品图放大 2× / 4×，玻璃纹理与标签边缘更清晰。",
        },
      },
      {
        id: "label",
        beforeSrc: "/tool-examples/upscaler-product-before.webp",
        afterSrc: "/tool-examples/upscaler-product-after.webp",
        sampleFileName: "product-label-sample.webp",
        title: { en: "Packaging print", "zh-CN": "包装字迹修复" },
        note: {
          en: "Sharpens soft product photography before marketplace upload.",
          "zh-CN": "增强柔和模糊的包装质感与小字边缘，适合上架前精修。",
        },
      },
      {
        id: "portrait",
        beforeSrc: "/tool-examples/upscaler-portrait-before.webp",
        afterSrc: "/tool-examples/upscaler-portrait-after.webp",
        sampleFileName: "portrait-lowres-sample.webp",
        title: { en: "Portrait clarity", "zh-CN": "人像高清放大" },
        note: {
          en: "Lifts resolution and facial clarity from compressed source photos.",
          "zh-CN": "提升压缩照片的分辨率与五官清晰度。",
        },
      },
    ],
  },
  {
    slug: "ai-watermark-remover",
    kind: "ai",
    engine: "marketing-runner",
    cardVisual: {
      kind: "split",
      beforeSrc: "/ai-watermark-remover/sneaker-proof-before.webp",
      afterSrc: "/ai-watermark-remover/sneaker-proof-after.webp",
    },
    sampleSrc: "/ai-watermark-remover/sneaker-proof-before.webp",
    sampleFileName: "sneaker-proof-sample.webp",
    examples: [
      {
        id: "proof-stamp",
        beforeSrc: "/ai-watermark-remover/sneaker-proof-before.webp",
        afterSrc: "/ai-watermark-remover/sneaker-proof-after.webp",
        sampleFileName: "sneaker-proof-sample.webp",
        title: { en: "Review stamp", "zh-CN": "审稿印章" },
        note: {
          en: "Clears draft stamps while preserving product logos and stitching.",
          "zh-CN": "去掉草稿审稿印章，保留鞋舌文字与产品原有纹理。",
        },
      },
      {
        id: "corner-mark",
        beforeSrc: "/ai-watermark-remover/travel-stamp-before.webp",
        afterSrc: "/ai-watermark-remover/travel-stamp-after.webp",
        sampleFileName: "travel-stamp-sample.webp",
        title: { en: "Date & corner mark", "zh-CN": "时间与角标" },
        note: {
          en: "Removes corner dates or timestamps without smearing the scene.",
          "zh-CN": "自然清除画面角落的时间戳和自定义角标。",
        },
      },
      {
        id: "tiled-preview",
        beforeSrc: "/ai-watermark-remover/desk-preview-before.webp",
        afterSrc: "/ai-watermark-remover/desk-preview-after.webp",
        sampleFileName: "desk-preview-sample.webp",
        title: { en: "Tiled overlay", "zh-CN": "平铺预览字" },
        note: {
          en: "Cleans full-frame draft text overlays across sunlit surfaces.",
          "zh-CN": "清除铺满画面的草稿预览字，自然还原桌面光影。",
        },
      },
    ],
  },
  {
    slug: "social-media-image-resizer",
    kind: "local",
    engine: "social-packs",
    cardVisual: {
      kind: "photo-badge",
      src: "/home-proof/sneakers.webp",
      badge: "3:4 · 4:5",
    },
    sampleSrc: "/home-proof/sneakers.webp",
    sampleFileName: "sneakers-sample.webp",
  },
  {
    slug: "image-resizer",
    kind: "local",
    engine: "browser-image",
    browserToolId: "image-resizer",
    cardVisual: {
      kind: "photo-badge",
      src: "/home-proof/watch.webp",
      badge: "PX / %",
    },
    sampleSrc: "/home-proof/watch.webp",
    sampleFileName: "watch-sample.webp",
  },
  {
    slug: "batch-image-cropper",
    kind: "local",
    engine: "browser-image",
    browserToolId: "batch-image-cropper",
    cardVisual: {
      kind: "photo-badge",
      src: "/batch-image-cropper/square-batch-proof.webp",
      badge: "1:1",
    },
    sampleSrc: "/home-proof/sneakers.webp",
    sampleFileName: "sneakers-crop-sample.webp",
    proofSrc: "/batch-image-cropper/square-batch-proof.webp",
  },
  {
    slug: "image-compressor",
    kind: "local",
    engine: "browser-image",
    browserToolId: "image-compressor",
    cardVisual: {
      kind: "photo-badge",
      src: "/home-proof/keyboard.webp",
      badge: "KB ↓",
    },
    sampleSrc: "/home-proof/keyboard.webp",
    sampleFileName: "keyboard-sample.webp",
  },
  {
    slug: "before-after-image-maker",
    kind: "local",
    engine: "before-after",
    cardVisual: {
      kind: "split",
      beforeSrc: "/before-after-image-maker/music-desk-before.webp",
      afterSrc: "/before-after-image-maker/music-desk-after.webp",
    },
    sampleSrc: "/before-after-image-maker/music-desk-before.webp",
    sampleFileName: "music-desk-before.webp",
  },
  {
    slug: "image-converter",
    kind: "local",
    engine: "browser-image",
    browserToolId: "image-converter",
    cardVisual: {
      kind: "photo-badge",
      src: "/home-proof/watch.webp",
      badge: "PNG/JPG",
    },
    sampleSrc: "/home-proof/watch.webp",
    sampleFileName: "watch-format-sample.webp",
  },
] as const;

export function getHomeToolBySlug(slug: string | null): HomeToolCatalogItem | undefined {
  if (!slug) return undefined;
  return HOME_TOOL_CATALOG.find((item) => item.slug === slug);
}

export function isLocalBrowserToolSlug(slug: string): slug is LocalBrowserToolSlug {
  return (
    slug === "image-resizer" ||
    slug === "batch-image-cropper" ||
    slug === "image-compressor" ||
    slug === "image-converter"
  );
}
