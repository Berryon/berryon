import type { MarketingLocale } from "../../lib/i18n";
import type { ModelProfileExample } from "./examples";

type RawModelProfileExample = Omit<ModelProfileExample, "observation">;

export const midjourneyExampleObservations: Record<string, Record<MarketingLocale, string>> = {
  "midjourney-night-fashion": {
    en: "Berryon Midjourney 8.2 still, 16:9 HD. A chrome coat under a night sign that reads berryon.ai. Check the sign spelling.",
    "zh-CN":
      "Berryon 的 Midjourney 8.2 成片，16:9 HD。金属外套站在写着 berryon.ai 的夜色招牌下。核对招牌拼写。",
    ja: "Berryon の Midjourney 8.2 静止画、16:9 HD。クロームのコートと、berryon.ai と読める夜の看板。綴りを確認する。",
    ko: "Berryon의 Midjourney 8.2 스틸, 16:9 HD. 크롬 코트와 berryon.ai로 읽히는 밤 간판. 철자를 확인한다.",
  },
  "midjourney-strap-watch": {
    en: "Berryon Midjourney 8.2 still, 16:9 HD. A steel wristwatch with the full link strap on stone, against a blank white wall. The dial has stick indices and no lettering.",
    "zh-CN":
      "Berryon 的 Midjourney 8.2 成片，16:9 HD。钢链腕表整条表带在画面里，躺在石头上，背后是空白白墙。表盘只有刻度，没有文字。",
    ja: "Berryon の Midjourney 8.2 静止画、16:9 HD。金属ブレス全体が見える腕時計が石の上にあり、背景は無地の白い壁。文字盤は棒インデックスのみで文字はない。",
    ko: "Berryon의 Midjourney 8.2 스틸, 16:9 HD. 링크 스트랩 전체가 보이는 스틸 시계가 돌 위에 있고, 뒤는 빈 흰 벽이다. 다이얼은 막대 인덱스뿐이고 글자가 없다.",
  },
  "midjourney-harbor-sign": {
    en: "Berryon Midjourney 8.2 still, 16:9 HD. A dusk colonnade above the water, with a blank black panel in the foreground. The panel has no lettering.",
    "zh-CN":
      "Berryon 的 Midjourney 8.2 成片，16:9 HD。黄昏的临水柱廊，前景是一块没有文字的黑色招牌。",
    ja: "Berryon の Midjourney 8.2 静止画、16:9 HD。水辺の黄昏の列柱と、前景の無地の黒いパネル。文字はない。",
    ko: "Berryon의 Midjourney 8.2 스틸, 16:9 HD. 물가의 해 질 녘 열주와 앞쪽의 빈 검은 패널. 글자가 없다.",
  },
  "midjourney-sneaker-wall": {
    en: "Berryon Midjourney 8.2 still, 16:9 HD. A pearl sneaker in front of a blank charcoal wall. The shoe has no logo.",
    "zh-CN": "Berryon 的 Midjourney 8.2 成片，16:9 HD。珍珠白球鞋在空白的炭黑墙前。鞋上没有标志。",
    ja: "Berryon の Midjourney 8.2 静止画、16:9 HD。パールのスニーカーと無地のチャコールの壁。靴にロゴはない。",
    ko: "Berryon의 Midjourney 8.2 스틸, 16:9 HD. 진주색 스니커가 빈 차콜 벽 앞에 있다. 신발에 로고가 없다.",
  },
};

/** Placed before the older cobalt watch, NORTHFRAME still life, and mask study. */
export const midjourneyLeadExamples: RawModelProfileExample[] = [
  {
    id: "midjourney-night-fashion",
    slug: "midjourney",
    modelId: "midjourney-v8.2",
    kind: "image",
    src: "/midjourney/night-fashion.webp",
    title: {
      en: "Night fashion",
      "zh-CN": "夜时装",
      ja: "ナイトファッション",
      ko: "나이트 패션",
    },
    prompt:
      'A 16:9 photograph of a huge black sign that says "berryon.ai" in giant white bold sans-serif letters. The sign text is exactly berryon.ai. A person in a chrome fashion coat stands small at the bottom right, seen from behind, on a rainy night street. No other text.',
    aspectRatio: "16:9",
  },
  {
    id: "midjourney-strap-watch",
    slug: "midjourney",
    modelId: "midjourney-v8.2",
    kind: "image",
    src: "/midjourney/strap-watch.webp",
    title: {
      en: "Strap watch",
      "zh-CN": "表带腕表",
      ja: "ストラップの時計",
      ko: "스트랩 시계",
    },
    prompt:
      "A 16:9 product photo. A plain white wall fills the background. The wall is completely blank. In front, a steel wristwatch with a long metal link strap lies on stone. The whole strap is visible. The watch dial is an unmarked brushed-steel disc with simple stick indices only. No letters, no numbers, no logo, no brand name, no writing anywhere, no watermark.",
    aspectRatio: "16:9",
  },
  {
    id: "midjourney-harbor-sign",
    slug: "midjourney",
    modelId: "midjourney-v8.2",
    kind: "image",
    src: "/midjourney/harbor-sign.webp",
    title: {
      en: "Harbor sign",
      "zh-CN": "海港招牌",
      ja: "港の看板",
      ko: "항구 간판",
    },
    prompt:
      "Atmospheric 16:9 dusk photograph of a concrete seaside pavilion with a long colonnade, warm interior lights, a dark ocean and a violet sky. In the lower foreground a freestanding matte-black panel is completely blank. No letters, no numbers, no logo, no people, no writing anywhere, no watermark.",
    aspectRatio: "16:9",
  },
  {
    id: "midjourney-sneaker-wall",
    slug: "midjourney",
    modelId: "midjourney-v8.2",
    kind: "image",
    src: "/midjourney/sneaker-wall.webp",
    title: {
      en: "Sneaker wall",
      "zh-CN": "球鞋墙",
      ja: "スニーカーの壁",
      ko: "스니커 월",
    },
    prompt:
      "A 16:9 photo. A plain charcoal wall fills the background and is completely blank. A pearl white chunky sneaker with a thick sole sits in front of the wall. The shoe is unmarked. No logo, no letters, no numbers, no writing anywhere, no watermark.",
    aspectRatio: "16:9",
  },
];
