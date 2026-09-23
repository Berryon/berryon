import type { MarketingLocale } from "../lib/i18n";
import type { MarketingPrompt, MarketingToolPage } from "./schemas";

const basePage: MarketingToolPage = {
  slug: "seamless-texture-generator",
  route: "/seamless-texture-generator",
  title: "Seamless Texture Generator",
  description:
    "Generate a square material texture with AI, or turn an uploaded image into a repeatable tile in your browser.",
  heroMode: "prompt-composer",
  primaryKeyword: "seamless texture generator",
  requiresReferenceImage: false,
  relatedTools: ["ai-image-upscaler", "ai-background-remover", "ai-logo-generator"],
  promptPresetIds: [],
  faqs: [
    {
      question: "What does the local tile mode do?",
      answer:
        "It centres and offsets your image so its outer edges repeat, then softly blends the new centre seam. Inspect the 3 by 3 repeat before using it.",
    },
    {
      question: "Will every image become a perfect seamless texture?",
      answer:
        "No. Large objects, text, strong shadows, and hard directional features can remain visible at the blended centre seam.",
    },
  ],
  seo: {
    title: "Seamless Texture Generator – Create Repeatable Material Tiles | Berryon",
    description:
      "Generate square material textures with AI or make an uploaded image tileable locally, inspect a 3 by 3 repeat, and download a PNG tile.",
    canonicalPath: "/seamless-texture-generator",
  },
};

const localizedPageCopy: Record<
  MarketingLocale,
  Pick<MarketingToolPage, "title" | "description" | "faqs" | "seo">
> = {
  en: basePage,
  "zh-CN": {
    title: "无缝纹理生成器",
    description: "用 AI 生成方形材质纹理，或在浏览器本地把自己的图片处理成可重复平铺的纹理。",
    faqs: [
      {
        question: "本地平铺处理会做什么？",
        answer: "它会居中裁成正方形、偏移四边并柔化新的中央接缝。下载前请先检查 3 × 3 重复预览。",
      },
      {
        question: "所有图片都能变成完美无缝纹理吗？",
        answer: "不能。大物体、文字、强阴影和方向性明显的结构仍可能在中央接缝处可见。",
      },
    ],
    seo: {
      title: "无缝纹理生成器：制作可重复平铺的材质贴图 | Berryon",
      description:
        "用 AI 生成方形材质纹理，或在浏览器本地把图片处理成可平铺纹理，检查 3 × 3 重复效果并下载 PNG。",
      canonicalPath: "/seamless-texture-generator",
    },
  },
  ja: {
    title: "シームレステクスチャ生成",
    description:
      "AIで正方形の素材テクスチャを作るか、画像をブラウザ内で繰り返し可能なタイルに変換します。",
    faqs: [
      {
        question: "ローカルのタイル処理は何をしますか？",
        answer:
          "画像を中央で正方形に切り抜き、端をずらして中央の継ぎ目をやわらげます。3 × 3 プレビューで確認できます。",
      },
      {
        question: "どんな画像も完全にシームレスになりますか？",
        answer:
          "いいえ。大きな物体、文字、強い影、方向性のある模様は中央の継ぎ目に残ることがあります。",
      },
    ],
    seo: {
      title: "シームレステクスチャ生成 | Berryon",
      description:
        "AIまたは手持ち画像から繰り返し可能な素材タイルを作り、3 × 3 プレビューで確認してPNGで保存できます。",
      canonicalPath: "/seamless-texture-generator",
    },
  },
  ko: {
    title: "심리스 텍스처 생성기",
    description:
      "AI로 정사각형 재질 텍스처를 만들거나 이미지를 브라우저에서 반복 가능한 타일로 변환하세요.",
    faqs: [
      {
        question: "로컬 타일 처리는 무엇을 하나요?",
        answer:
          "이미지를 중앙 정사각형으로 자르고 가장자리를 옮긴 뒤 새 중앙 이음새를 부드럽게 합니다. 3 × 3 미리보기로 확인하세요.",
      },
      {
        question: "모든 이미지가 완벽한 심리스 텍스처가 되나요?",
        answer:
          "아닙니다. 큰 물체, 글자, 강한 그림자, 방향성이 뚜렷한 무늬는 중앙 이음새에 남을 수 있습니다.",
      },
    ],
    seo: {
      title: "심리스 텍스처 생성기 | Berryon",
      description:
        "AI 또는 내 이미지로 반복 가능한 재질 타일을 만들고 3 × 3 반복을 확인한 뒤 PNG로 다운로드하세요.",
      canonicalPath: "/seamless-texture-generator",
    },
  },
};

export function getSeamlessTextureToolPage(locale: MarketingLocale): MarketingToolPage {
  return { ...basePage, ...localizedPageCopy[locale] };
}

export const seamlessTextureToolPage = getSeamlessTextureToolPage("en");

export const seamlessTextureExamples = [
  {
    src: "/seamless-texture-generator/iridescent-woven-fabric.webp",
    label: "Iridescent woven fabric",
  },
  {
    src: "/seamless-texture-generator/cobalt-crackle-terracotta.webp",
    label: "Cobalt crackle terracotta",
  },
  {
    src: "/seamless-texture-generator/bioluminescent-moss-rock.webp",
    label: "Bioluminescent moss rock",
  },
  {
    src: "/seamless-texture-generator/recycled-aluminum-waves.webp",
    label: "Recycled aluminum waves",
  },
] as const;

// This logical reference must be published to the marketing asset manifest before the route ships.
export const seamlessTexturePrompt: MarketingPrompt = {
  slug: "seamless-material-tile",
  title: "Material tile",
  description: "Describe only the surface material, grain, color, and finish.",
  mediaType: "image",
  category: ["product-photography"],
  recommendedModel: "gpt-image-2.5-flare",
  compatibleModels: ["gpt-image-2.5-flare"],
  thumbnail: seamlessTextureExamples[0].src,
  aspectRatio: "1 / 1",
  prompt: "",
  suggestedParams: { aspectRatio: "1:1" },
  featured: false,
};

const localizedPromptCopy: Record<
  MarketingLocale,
  Pick<MarketingPrompt, "title" | "description">
> = {
  en: seamlessTexturePrompt,
  "zh-CN": { title: "材质纹理", description: "描述表面材质、颗粒、颜色和光泽即可。" },
  ja: { title: "素材テクスチャ", description: "表面の素材、粒子、色、仕上げを説明してください。" },
  ko: { title: "재질 텍스처", description: "표면 재질, 입자, 색상과 마감을 설명하세요." },
};

export function getSeamlessTexturePrompt(locale: MarketingLocale): MarketingPrompt {
  return { ...seamlessTexturePrompt, ...localizedPromptCopy[locale] };
}
