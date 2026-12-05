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
    {
      question: "What is a seamless texture?",
      answer:
        "A texture whose left edge continues into its right edge, and its top into its bottom, so copies placed side by side show no seam. Weave, stone, and brushed metal should read as one continuous surface at any repeat.",
    },
    {
      question: "How do I make an image tileable?",
      answer:
        "Upload the image, run the local tile pass, then open the 3 by 3 repeat. The pass crops square, offsets the edges, and blends the new centre seam. Large objects or hard shadows can still break the repeat, so judge the preview before downloading.",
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
      {
        question: "什么算无缝纹理？",
        answer:
          "左边接上右边、上边接下边都看不出接缝的纹理。编织、石材和拉丝金属在任何重复次数下都应该像同一块连续表面。",
      },
      {
        question: "怎么把一张图片做成可平铺的？",
        answer:
          "上传图片、运行本地平铺处理，再打开 3×3 重复预览。处理会裁成正方形、偏移四边并柔化新的中央接缝；大物体或强阴影仍可能破坏重复，下载前先看预览再决定。",
      },
    ],
    seo: {
      title: "无缝纹理生成器：可重复平铺的材质贴图 | Berryon",
      description:
        "AI 无缝纹理生成器：一键制作可平铺的方形 3D 材质贴图，浏览编织布料、陶土、苔藓与金属真实示例，支持 3×3 无缝重复预览并直接下载高清 PNG。",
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
      {
        question: "シームレステクスチャとは何ですか？",
        answer:
          "左端が右端に、上端が下端につながり、並べても継ぎ目が見えないテクスチャです。織物、石材、ヘアライン金属は何回繰り返しても一枚の面として見える必要があります。",
      },
      {
        question: "画像をタイル化するには？",
        answer:
          "画像をアップロードしてローカルのタイル処理を実行し、3×3 の繰り返しを開きます。処理は正方形に切り抜き、端をずらして新しい中央の継ぎ目をやわらげます。大きな物体や強い影は繰り返しを壊すことがあるので、ダウンロード前にプレビューで判断してください。",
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
      {
        question: "심리스 텍스처란 무엇인가요?",
        answer:
          "왼쪽 끝이 오른쪽 끝으로, 위쪽이 아래쪽으로 이어져 나란히 붙여도 이음새가 보이지 않는 텍스처입니다. 직조, 석재, 헤어라인 금속은 몇 번을 반복해도 하나의 면처럼 보여야 합니다.",
      },
      {
        question: "이미지를 타일로 만들려면?",
        answer:
          "이미지를 올리고 로컬 타일 처리를 실행한 뒤 3×3 반복을 엽니다. 처리 과정은 정사각형으로 자르고 가장자리를 옮긴 뒤 새 중앙 이음새를 부드럽게 합니다. 큰 물체나 강한 그림자는 반복을 깨뜨릴 수 있으니 다운로드 전에 미리보기로 판단하세요.",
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
  recommendedModel: "gpt-image-2.6-flare",
  compatibleModels: ["gpt-image-2.6-flare"],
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
