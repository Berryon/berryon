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
    en: "Berryon Midjourney 8.2 still, 16:9 HD. A steel wristwatch with the link strap in frame, in front of a wall that reads berryon.ai. Check the wall spelling and that the strap is visible.",
    "zh-CN":
      "Berryon 的 Midjourney 8.2 成片，16:9 HD。钢链腕表的表带在画面里，背后的墙写着 berryon.ai。核对墙面拼写，并确认表带可见。",
    ja: "Berryon の Midjourney 8.2 静止画、16:9 HD。金属ブレスの腕時計と、berryon.ai と読める壁。綴りとストラップが見えるかを確認する。",
    ko: "Berryon의 Midjourney 8.2 스틸, 16:9 HD. 링크 스트랩이 보이는 스틸 시계와 berryon.ai가 읽히는 벽. 철자와 스트랩을 확인한다.",
  },
  "midjourney-harbor-sign": {
    en: "Berryon Midjourney 8.2 still, 16:9 HD. A dusk colonnade above the water, with a sign that reads berryon.ai. Check the sign spelling.",
    "zh-CN":
      "Berryon 的 Midjourney 8.2 成片，16:9 HD。黄昏的临水柱廊，招牌写着 berryon.ai。核对招牌拼写。",
    ja: "Berryon の Midjourney 8.2 静止画、16:9 HD。水辺の黄昏の列柱と、berryon.ai と読める看板。綴りを確認する。",
    ko: "Berryon의 Midjourney 8.2 스틸, 16:9 HD. 물가의 해 질 녘 열주와 berryon.ai가 읽히는 간판. 철자를 확인한다.",
  },
  "midjourney-sneaker-wall": {
    en: "Berryon Midjourney 8.2 still, 16:9 HD. A pearl sneaker in front of a wall that reads berryon.ai. Check the wall spelling.",
    "zh-CN":
      "Berryon 的 Midjourney 8.2 成片，16:9 HD。珍珠白球鞋前方的墙写着 berryon.ai。核对墙面拼写。",
    ja: "Berryon の Midjourney 8.2 静止画、16:9 HD。パールのスニーカーと、berryon.ai と読める壁。綴りを確認する。",
    ko: "Berryon의 Midjourney 8.2 스틸, 16:9 HD. 진주색 스니커와 berryon.ai가 읽히는 벽. 철자를 확인한다.",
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
      'A 16:9 product photo. A white wall fills the background with giant black bold letters that say "berryon.ai". The wall text is exactly berryon.ai and nothing else. In front, a steel wristwatch with a long metal link strap lies on stone. The whole strap is visible. The watch dial has no letters.',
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
      "Atmospheric 16:9 dusk photograph of a concrete seaside pavilion with a long colonnade, warm interior lights, a dark ocean and a violet sky. In the lower foreground a freestanding black sign is large enough to read clearly and shows only the exact text berryon.ai in white sans-serif letters. No people, no other writing, no watermark.",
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
      'A 16:9 photo. A black wall has giant white bold letters that say "berryon.ai". The wall text is exactly berryon.ai. A pearl white chunky sneaker with a thick sole sits in front of the wall. No logos on the shoe. No other text.',
    aspectRatio: "16:9",
  },
];
