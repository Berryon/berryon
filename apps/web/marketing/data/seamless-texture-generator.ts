import type { MarketingLocale } from "../lib/i18n";
import type { MarketingPrompt, MarketingToolPage } from "./schemas";

const basePage: MarketingToolPage = {
  slug: "seamless-texture-generator",
  route: "/seamless-texture-generator",
  title: "Seamless Texture Generator",
  description:
    "Describe a square material surface, or make an image you own tileable in the browser and inspect a 3 by 3 repeat.",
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
    title: "Seamless Texture Generator – Repeatable Material Tiles | Berryon",
    description:
      "Seamless texture generator for square material tiles. Judge weave, glaze, moss, and metal stills, then inspect a 3×3 repeat and download a PNG.",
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
    description: "描述方形材质表面，或在浏览器里把你的图片做成可平铺纹理，并检查 3×3 重复。",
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
      title: "无缝纹理生成器：可重复平铺的材质贴图 | Berryon",
      description:
        "无缝纹理生成器，用来制作方形材质贴图。查看编织、陶土、苔藓和金属静帧，检查 3×3 重复后下载 PNG。",
      canonicalPath: "/seamless-texture-generator",
    },
  },
  ja: {
    title: "シームレステクスチャ生成",
    description:
      "正方形の素材表面を書くか、手持ち画像をブラウザ内でタイル化し、3×3 の繰り返しを確認します。",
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
        "シームレステクスチャ生成で正方形の素材タイルを作れます。織物、陶土、苔、金属の作例を見て 3×3 の繰り返しを確認し、PNG で保存できます。",
      canonicalPath: "/seamless-texture-generator",
    },
  },
  ko: {
    title: "심리스 텍스처 생성기",
    description:
      "정사각형 재질 표면을 설명하거나, 내 이미지를 브라우저에서 타일로 만든 뒤 3×3 반복을 확인하세요.",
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
        "심리스 텍스처 생성기로 정사각형 재질 타일을 만드세요. 직조, 테라코타, 이끼, 금속 스틸을 보고 3×3 반복을 확인한 뒤 PNG로 받으세요.",
      canonicalPath: "/seamless-texture-generator",
    },
  },
};

export function getSeamlessTextureToolPage(locale: MarketingLocale): MarketingToolPage {
  return { ...basePage, ...localizedPageCopy[locale] };
}

export const seamlessTextureToolPage = getSeamlessTextureToolPage("en");

export const seamlessTextureExampleIds = [
  "iridescent-woven-fabric",
  "cobalt-crackle-terracotta",
  "bioluminescent-moss-rock",
  "recycled-aluminum-waves",
] as const;

export type SeamlessTextureExampleId = (typeof seamlessTextureExampleIds)[number];

export const seamlessTextureRepeatIds = [
  "iridescent-woven-fabric",
  "cobalt-crackle-terracotta",
] as const satisfies readonly SeamlessTextureExampleId[];

export const seamlessTextureExamples = [
  {
    id: "iridescent-woven-fabric",
    src: "/seamless-texture-generator/iridescent-woven-fabric.webp",
    label: "Iridescent woven fabric",
  },
  {
    id: "cobalt-crackle-terracotta",
    src: "/seamless-texture-generator/cobalt-crackle-terracotta.webp",
    label: "Cobalt crackle terracotta",
  },
  {
    id: "bioluminescent-moss-rock",
    src: "/seamless-texture-generator/bioluminescent-moss-rock.webp",
    label: "Bioluminescent moss rock",
  },
  {
    id: "recycled-aluminum-waves",
    src: "/seamless-texture-generator/recycled-aluminum-waves.webp",
    label: "Recycled aluminum waves",
  },
] as const satisfies readonly {
  id: SeamlessTextureExampleId;
  src: string;
  label: string;
}[];

export function seamlessTextureShowsRepeat(id: SeamlessTextureExampleId) {
  return (seamlessTextureRepeatIds as readonly SeamlessTextureExampleId[]).includes(id);
}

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
