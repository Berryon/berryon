import type { MarketingLocale } from "../lib/i18n";
import {
  applyMarketingTryoutStyle,
  getMarketingTryoutStyle,
  type MarketingTryoutStyle,
} from "./marketing-tryout-style";
import type { MarketingPrompt } from "./schemas";

export type GptImage2TryoutStyle = MarketingTryoutStyle;

export const GPT_IMAGE_2_DEFAULT_TRYOUT_STYLE_ID = "photoreal";

export const gptImage2TryoutStyles = [
  {
    id: "photoreal",
    previewSrc: "/gpt-image-25/ibis-photo.webp",
    copy: {
      en: ["Photoreal", "Same scarlet ibis as a cinematic wildlife photograph."],
      "zh-CN": ["写实照片", "同一只朱鹮，电影感野生动物摄影。"],
      ja: ["フォトリアル", "同じ朱鷺を映画的な野生動物写真に。"],
      ko: ["포토리얼", "같은 주홍따오기를 시네마틱 야생 사진으로."],
    },
    guidance:
      "Render as a natural, on-location 35mm photograph. True-to-life surface texture, directional daylight with soft shadow falloff, believable anatomy, and subtle fine film grain. Avoid plastic sheen, over-saturated HDR, text, or watermarks.",
  },
  {
    id: "cut-paper",
    previewSrc: "/gpt-image-25/ibis-paper.webp",
    copy: {
      en: ["Cut paper", "The same bird rebuilt as layered handmade paper."],
      "zh-CN": ["剪纸拼贴", "同一只鸟，用分层手作纸重新搭出来。"],
      ja: ["切り紙", "同じ鳥を、重ねた手作りの紙で組み立てる。"],
      ko: ["오린 종이", "같은 새를 겹친 수제 종이로 다시 만듭니다."],
    },
    guidance:
      "Render as a tactile layered cut-paper illustration on warm cotton stock. Distinct hand-cut fibrous paper edges, stepped elevation shadows between stacked paper planes, bold simplified silhouettes, and matte pigment ink. No photographic feathers, skin, or glossy gradients.",
  },
  {
    id: "clay",
    previewSrc: "/gpt-image-25/ibis-clay.webp",
    copy: {
      en: ["Handmade clay", "The same bird as a stop-motion clay figure."],
      "zh-CN": ["手捏黏土", "同一只鸟，捏成定格动画黏土偶。"],
      ja: ["手作りクレイ", "同じ鳥を、ストップモーションの粘土人形に。"],
      ko: ["손빚은 클레이", "같은 새를 스톱모션 클레이 인형으로."],
    },
    guidance:
      "Render as a handcrafted stop-motion clay miniature set. Matte plasticine with visible thumb impressions, rolled clay seams, chunky simplified silhouettes, practical tabletop lighting, and shallow miniature depth of field. Not glossy 3D plastic or a live photograph.",
  },
  {
    id: "risograph",
    previewSrc: "/gpt-image-25/ibis-ink.webp",
    copy: {
      en: ["Risograph", "The same bird as a two-ink art print."],
      "zh-CN": ["孔版印刷", "同一只鸟，做成双色孔版艺术印刷。"],
      ja: ["リソグラフ", "同じ鳥を、2色のアートプリントに。"],
      ko: ["리소그래프", "같은 새를 두 가지 잉크 아트 프린트로."],
    },
    guidance:
      "Render as a two-ink risograph art print on warm ivory uncoated stock. Translucent soy spot inks with overprint blends, coarse halftone grain, deliberate slight registration offset, and generous open paper margins. Flat face-on print, no wall mockup or frame.",
  },
  {
    id: "anime",
    previewSrc: "/style-collection/anime-after.webp",
    copy: {
      en: ["Anime film", "A windswept still, drawn frame by frame."],
      "zh-CN": ["动漫电影感", "像电影里的一帧手绘。"],
      ja: ["アニメ映画風", "映画のワンシーンのような手描き。"],
      ko: ["애니 영화", "영화의 한 장면처럼 그려진 스틸."],
    },
    guidance:
      "Render as a hand-drawn feature anime film still. Confident fine ink linework, restrained two-tone cel shading with cool atmospheric shadows, gouache-painted backgrounds, believable proportions, and warm key light. No glossy 3D or named show imitation.",
  },
  {
    id: "vintage",
    previewSrc: "/style-collection/vintage-after.webp",
    copy: {
      en: ["Vintage print", "Grainy ink and warm paper, mid-century poster."],
      "zh-CN": ["复古印刷", "颗粒油墨与暖色纸面，50年代印刷海报感。"],
      ja: ["レトロ印刷", "粒子のあるインクと温かな紙のポスター。"],
      ko: ["빈티지 인쇄", "입자 있는 잉크와 따뜻한 종이의 포스터."],
    },
    guidance:
      "Render as a flat 1950s mid-century offset print poster on warm uncoated ivory stock. Limited 3–4 ink palette, decisive geometric planes, coarse halftone texture, slight ink coverage variation, and subtle registration shift. Full-bleed flat artwork, no frame or wall mockup.",
  },
  {
    id: "comic",
    previewSrc: "/style-collection/comic-after.webp",
    copy: {
      en: ["Graphic novel", "Bold ink, halftone, and graphic shadow."],
      "zh-CN": ["欧美漫画", "粗墨线、网点与图形阴影。"],
      ja: ["グラフィックノベル", "太いインク、網点、グラフィックな影。"],
      ko: ["그래픽 노블", "굵은 잉크, 망점, 그래픽 그림자."],
    },
    guidance:
      "Render as a composed graphic-novel panel on matte newsprint. Expressive variable-weight black brush ink, crisp spotted-black shadow masses, restrained Ben-Day halftone dots, and a muted editorial print palette. Believable adult proportions; no speech bubbles unless requested.",
  },
  {
    id: "oil-painting",
    previewSrc: "/photo-to-oil-painting/example-1.webp",
    copy: {
      en: ["Oil painting", "Broad painted strokes and visible pigment."],
      "zh-CN": ["油画笔触", "宽笔触与可见颜料。"],
      ja: ["油絵", "大きな筆致と絵具の質感。"],
      ko: ["유화", "넓은 붓질과 보이는 물감."],
    },
    guidance:
      "Render as an oil painting on primed linen. Confident directional hog-bristle strokes following form, warm impasto highlights against thin cool glazed shadows, rich mineral pigments, and soft lost-and-found edges. Never photographic or airbrushed.",
  },
] as const satisfies readonly GptImage2TryoutStyle[];

export type GptImage2TryoutStyleId = (typeof gptImage2TryoutStyles)[number]["id"];

export function getGptImage2TryoutStyle(id: string | null | undefined) {
  return getMarketingTryoutStyle(gptImage2TryoutStyles, id)!;
}

export function gptImage2TryoutStylePromptSlug(styleId: string) {
  return `gpt-image-2-style-${getGptImage2TryoutStyle(styleId).id}`;
}

export function applyGptImage2TryoutStyle(userPrompt: string, styleId: string) {
  return applyMarketingTryoutStyle(
    userPrompt,
    getGptImage2TryoutStyle(styleId),
    "gpt-image-2-style",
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
      "A giant panda sitting in a bamboo grove at dawn, three-quarter view, mist between the stalks.",
  },
  "zh-CN": {
    title: "你的主题",
    description: "写下你想生成的内容。生成时会套用所选风格。",
    prompt: "一只大熊猫坐在晨雾竹林里，四分之三侧面，竹秆之间有薄雾。",
  },
  ja: {
    title: "モチーフ",
    description: "作りたいものを書く。生成時に選んだスタイルがかかります。",
    prompt: "夜明けの竹林に座るジャイアントパンダ。斜め前から、茎のあいだに朝霧。",
  },
  ko: {
    title: "주제",
    description: "만들고 싶은 것을 적으세요. 생성할 때 선택한 스타일이 적용됩니다.",
    prompt: "새벽 대나무 숲에 앉은 자이언트 팬더, 사분의 삼 측면, 줄기 사이 안개.",
  },
};

export function getGptImage2TryoutStarter(locale: MarketingLocale): MarketingPrompt {
  const copy = starterCopy[locale];
  return {
    slug: "gpt-image-2-tryout-subject",
    title: copy.title,
    description: copy.description,
    mediaType: "image",
    category: ["product-photography"],
    recommendedModel: "gpt-image-2",
    compatibleModels: ["gpt-image-2"],
    thumbnail: "/gpt-image-25/ibis-photo.webp",
    prompt: copy.prompt,
    suggestedParams: { aspectRatio: "1:1", outputs: 1 },
    aspectRatio: "1 / 1",
    featured: false,
  };
}
