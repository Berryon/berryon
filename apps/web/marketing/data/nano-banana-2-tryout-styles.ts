import type { MarketingLocale } from "../lib/i18n";
import { gptImage2TryoutStyles } from "./gpt-image-2-tryout-styles";
import {
  applyMarketingTryoutStyle,
  getMarketingTryoutStyle,
  type MarketingTryoutStyle,
} from "./marketing-tryout-style";
import type { MarketingPrompt } from "./schemas";

export type NanoBanana2TryoutStyle = MarketingTryoutStyle;

export const NANO_BANANA_2_DEFAULT_TRYOUT_STYLE_ID = "photoreal";

/** Style chips reuse the shared GPT preview stills (ibis / style-collection). */
export const nanoBanana2TryoutStyles: readonly NanoBanana2TryoutStyle[] = gptImage2TryoutStyles;

export function getNanoBanana2TryoutStyle(id: string | null | undefined) {
  return getMarketingTryoutStyle(nanoBanana2TryoutStyles, id)!;
}

export function nanoBanana2TryoutStylePromptSlug(styleId: string) {
  return `nano-banana-2-style-${getNanoBanana2TryoutStyle(styleId).id}`;
}

export function applyNanoBanana2TryoutStyle(userPrompt: string, styleId: string) {
  return applyMarketingTryoutStyle(
    userPrompt,
    getNanoBanana2TryoutStyle(styleId),
    "nano-banana-2-style",
  );
}

const starterCopy: Record<
  MarketingLocale,
  Pick<MarketingPrompt, "title" | "description" | "prompt">
> = {
  en: {
    title: "Your subject",
    description: "Describe what you want. A style is applied when you generate.",
    prompt:
      "A red fox sitting on a mossy stone at dusk, three-quarter view, mist between the trees.",
  },
  "zh-CN": {
    title: "你的主题",
    description: "写下你想生成的内容。生成时会套用所选风格。",
    prompt: "一只赤狐坐在黄昏的苔石上，四分之三侧面，树间有薄雾。",
  },
  ja: {
    title: "モチーフ",
    description: "作りたいものを書く。生成時に選んだスタイルがかかります。",
    prompt: "夕暮れの苔むした石に座るアカギツネ。斜め前から、木々のあいだに霧。",
  },
  ko: {
    title: "주제",
    description: "만들고 싶은 것을 적으세요. 생성할 때 선택한 스타일이 적용됩니다.",
    prompt: "해 질 녘 이끼 낀 돌 위에 앉은 붉은여우, 사분의 삼 측면, 나무 사이 안개.",
  },
};

export function getNanoBanana2TryoutStarter(locale: MarketingLocale): MarketingPrompt {
  const copy = starterCopy[locale];
  return {
    slug: "nano-banana-2-tryout-subject",
    title: copy.title,
    description: copy.description,
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "nano-banana-2",
    compatibleModels: ["nano-banana-2"],
    thumbnail: "/gpt-image-25/ibis-photo.webp",
    prompt: copy.prompt,
    suggestedParams: { aspectRatio: "1:1", outputs: 1 },
    aspectRatio: "1 / 1",
    featured: false,
  };
}
