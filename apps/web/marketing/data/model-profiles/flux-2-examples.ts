import type { MarketingLocale } from "../../lib/i18n";
import type { ModelProfileExample } from "./examples";

type RawModelProfileExample = Omit<ModelProfileExample, "observation">;

export const flux2ExampleObservations: Record<string, Record<MarketingLocale, string>> = {
  "flux-2-night-fashion": {
    en: "Berryon FLUX.2 Pro still, 16:9, 2K. A chrome mannequin in a rainy alley under a neon sign that reads berryon.ai. Check the neon spelling.",
    "zh-CN":
      "Berryon 的 FLUX.2 Pro 成片，16:9，2K。雨巷里的金属模特，霓虹写着 berryon.ai。核对霓虹拼写。",
    ja: "Berryon の FLUX.2 Pro 静止画、16:9、2K。雨の路地のクロムマネキンと、berryon.ai と読めるネオン。綴りを確認する。",
    ko: "Berryon의 FLUX.2 Pro 스틸, 16:9, 2K. 비 오는 골목의 크롬 마네킹, 네온이 berryon.ai로 읽힌다. 철자를 확인한다.",
  },
  "flux-2-court-line": {
    en: "Berryon FLUX.2 Pro still, 16:9, 2K. An empty dusk court with berryon.ai painted across the center circle. Check the painted letters.",
    "zh-CN":
      "Berryon 的 FLUX.2 Pro 成片，16:9，2K。黄昏空球场，中圈写着 berryon.ai。核对场地文字。",
    ja: "Berryon の FLUX.2 Pro 静止画、16:9、2K。夕暮れの空きコート、センターサークルに berryon.ai。文字を確認する。",
    ko: "Berryon의 FLUX.2 Pro 스틸, 16:9, 2K. 해 질 녘 빈 코트, 센터 서클에 berryon.ai. 글자를 확인한다.",
  },
  "flux-2-charge-plaza": {
    en: "Berryon FLUX.2 Pro still, 16:9, 2K. A pearl electric car under a plaza sign that reads berryon.ai. Check the sign spelling.",
    "zh-CN":
      "Berryon 的 FLUX.2 Pro 成片，16:9，2K。珍珠白电动车停在写着 berryon.ai 的广场招牌下。核对招牌拼写。",
    ja: "Berryon の FLUX.2 Pro 静止画、16:9、2K。パールの電気自動車と、berryon.ai と読める広場の看板。綴りを確認する。",
    ko: "Berryon의 FLUX.2 Pro 스틸, 16:9, 2K. 진주색 전기차와 berryon.ai가 읽히는 광장 간판. 철자를 확인한다.",
  },
  "flux-2-dessert-card": {
    en: "Berryon FLUX.2 Pro still, 16:9, 2K. A black-sesame dessert in front of a card that reads berryon.ai. Check the card spelling.",
    "zh-CN":
      "Berryon 的 FLUX.2 Pro 成片，16:9，2K。黑芝麻甜品前方的立牌写着 berryon.ai。核对立牌拼写。",
    ja: "Berryon の FLUX.2 Pro 静止画、16:9、2K。黒ごまのデザートと、berryon.ai と読めるカード。綴りを確認する。",
    ko: "Berryon의 FLUX.2 Pro 스틸, 16:9, 2K. 검은깨 디저트 앞 카드가 berryon.ai로 읽힌다. 철자를 확인한다.",
  },
};

/** Placed before the older bookshop interior and oxblood poster. */
export const flux2LeadExamples: RawModelProfileExample[] = [
  {
    id: "flux-2-night-fashion",
    slug: "flux-2",
    modelId: "flux-2-pro",
    kind: "image",
    src: "/flux-2/night-fashion.webp",
    imageSize: "2K",
    title: {
      en: "Night fashion",
      "zh-CN": "夜时装",
      ja: "ナイトファッション",
      ko: "나이트 패션",
    },
    prompt:
      'Cinematic 16:9 night fashion photograph. A faceless chrome mannequin wears a sculptural silver technical jacket in a rain-soaked alley. One enormous neon sign fills the top third and reads exactly "berryon.ai" in clean white sans-serif letters, glowing cyan and magenta, reflected in the wet asphalt. The only readable text is berryon.ai. No people, no faces, no other words, no serum bottles, no plants, no watermark.',
    aspectRatio: "16:9",
  },
  {
    id: "flux-2-court-line",
    slug: "flux-2",
    modelId: "flux-2-pro",
    kind: "image",
    src: "/flux-2/court-line.webp",
    imageSize: "2K",
    title: {
      en: "Court line",
      "zh-CN": "球场标线",
      ja: "コートの文字",
      ko: "코트 라인",
    },
    prompt:
      'Striking 16:9 overhead photograph of an empty outdoor basketball court at dusk. Vivid orange key and center circle on deep blue concrete. Across the center circle, huge crisp white sans-serif letters spell exactly "berryon.ai" and nothing else. Long sodium-vapor shadows. The only readable text is berryon.ai. No players, no ball, no extra text, no serum bottles, no plants, no watermark.',
    aspectRatio: "16:9",
  },
  {
    id: "flux-2-charge-plaza",
    slug: "flux-2",
    modelId: "flux-2-pro",
    kind: "image",
    src: "/flux-2/charge-plaza.webp",
    imageSize: "2K",
    title: {
      en: "Charge plaza",
      "zh-CN": "充电广场",
      ja: "充電広場",
      ko: "충전 광장",
    },
    prompt:
      'Dramatic 16:9 night photograph of a pearl-white electric concept car at a sculptural charging plaza. Behind the car, a monumental backlit sign spans the frame and reads exactly "berryon.ai" in huge white sans-serif letters on a black panel. Cyan rim light, wet pavement reflections. The only readable text is berryon.ai. No people, no license-plate text, no other words, no serum bottles, no plants, no watermark.',
    aspectRatio: "16:9",
  },
  {
    id: "flux-2-dessert-card",
    slug: "flux-2",
    modelId: "flux-2-pro",
    kind: "image",
    src: "/flux-2/dessert-card.webp",
    imageSize: "2K",
    title: {
      en: "Dessert card",
      "zh-CN": "甜品立牌",
      ja: "デザートカード",
      ko: "디저트 카드",
    },
    prompt:
      'High-end 16:9 food photograph of a glossy black-sesame entremet on a dark stone slab, one gold spoon, a pool of sesame cream. Behind the dessert, a large upright cream card fills the background and reads exactly "berryon.ai" in huge black sans-serif letters, kept sharp. The only readable text is berryon.ai. No other words, no bottles, no leaves, no flowers, no serum, no watermark.',
    aspectRatio: "16:9",
  },
];
