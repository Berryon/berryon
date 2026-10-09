import type { MarketingLocale } from "../lib/i18n";
import { gptImage2TryoutStyles } from "./gpt-image-2-tryout-styles";
import {
  applyMarketingTryoutStyle,
  getMarketingTryoutStyle,
  type MarketingTryoutStyle,
} from "./marketing-tryout-style";
import type { MarketingPrompt } from "./schemas";

export type Seedream5LiteTryoutStyle = MarketingTryoutStyle;

/** Style chips reuse the shared GPT preview stills (ibis / style-collection). */
export const seedream5LiteTryoutStyles: readonly Seedream5LiteTryoutStyle[] = gptImage2TryoutStyles;

export function getSeedream5LiteTryoutStyle(id: string | null | undefined) {
  return getMarketingTryoutStyle(seedream5LiteTryoutStyles, id)!;
}

export function applySeedream5LiteTryoutStyle(userPrompt: string, styleId: string) {
  return applyMarketingTryoutStyle(
    userPrompt,
    getSeedream5LiteTryoutStyle(styleId),
    "seedream-5-lite-style",
  );
}

const starterCopy: Record<
  MarketingLocale,
  Pick<MarketingPrompt, "title" | "description" | "prompt">
> = {
  en: {
    title: "Your subject",
    description: "Describe what you want. A style is applied when you generate.",
    prompt: "A navy wool coat on a wooden chair by a tall window, late afternoon, no text.",
  },
  "zh-CN": {
    title: "你的主题",
    description: "写下你想生成的内容。生成时会套用所选风格。",
    prompt: "傍晚，高窗边的木椅上搭着一件藏青色羊毛外套，画面里不要文字。",
  },
  ja: {
    title: "モチーフ",
    description: "作りたいものを書く。生成時に選んだスタイルがかかります。",
    prompt: "夕暮れ、高い窓辺の木の椅子にかかった紺のウールコート。文字は入れない。",
  },
  ko: {
    title: "주제",
    description: "만들고 싶은 것을 적으세요. 생성할 때 선택한 스타일이 적용됩니다.",
    prompt: "늦은 오후, 높은 창가의 나무 의자에 걸친 남색 울 코트. 글자 없음.",
  },
};

export function getSeedream5LiteTryoutStarter(locale: MarketingLocale): MarketingPrompt {
  const copy = starterCopy[locale];
  return {
    slug: "seedream-5-lite-tryout-subject",
    title: copy.title,
    description: copy.description,
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: "seedream-5-lite",
    compatibleModels: ["seedream-5-lite"],
    thumbnail: "/gpt-image-25/ibis-photo.webp",
    prompt: copy.prompt,
    suggestedParams: { aspectRatio: "3:4", imageSize: "2K", outputs: 1 },
    aspectRatio: "3 / 4",
    featured: false,
  };
}
