import type { MarketingLocale } from "../../lib/i18n";
import { MARKETING_PRICES as PRICES } from "../../lib/marketing-price";

export const logoGeneratorCopy = {
  en: {
    headline: "Design a logo from your brand name.",
    body: `A square logo costs ${PRICES.logo} on GPT Image 2.6 Flare or ${PRICES.logoAlt} on Nano Banana 2.1. Make sculptural initials, playful lettering, or a symbol you remember, then keep editing the image in the canvas.`,
    create: "Design my logo",
    explore: "Explore the styles",
    gallery: "Eight brand personalities, eight logos.",
    galleryBody:
      "Eight original concept studies, generated with the models available in this tool. Choose a direction to start your own brand brief.",
    choose: "Choose this style",
    generated: "Generated with",
    note: "Start with a brand name and a few words about its personality. The result is an image you can continue editing in the canvas.",
  },
  "zh-CN": {
    headline: "让品牌，拥有自己的样子。",
    body: `方形标志在 GPT Image 2.6 Flare 上是 ${PRICES.logo}，在 Nano Banana 2.1 上是 ${PRICES.logoAlt}。雕塑感字母、趣味字标、让人记住的符号，再把图片带进画布继续改。`,
    create: "设计我的 Logo",
    explore: "探索风格",
    gallery: "不同个性，不同标志。",
    galleryBody: "八组原创概念示例，均由本工具支持的模型生成。选一个方向，开始描述你的品牌。",
    choose: "选择这个风格",
    generated: "生成模型",
    note: "从品牌名字和几句个性描述开始。生成结果为图片，可以带进画布继续编辑。",
  },
  ja: {
    headline: "ブランドに、そのブランドだけの表情を。",
    body: `正方形のロゴは GPT Image 2.6 Flare で ${PRICES.logo}、Nano Banana 2.1 で ${PRICES.logoAlt} です。彫刻的なイニシャル、遊び心ある文字、記憶に残るシンボルを、キャンバスで引き続き編集できます。`,
    create: "ロゴをデザイン",
    explore: "スタイルを見る",
    gallery: "個性が違えば、ロゴも違う。",
    galleryBody:
      "このツールのモデルで生成した8つのオリジナルコンセプト。方向を選び、ブランドの説明から始めましょう。",
    choose: "このスタイルを選ぶ",
    generated: "生成モデル",
    note: "ブランド名と個性を伝える短い説明から。生成した画像はキャンバスで編集を続けられます。",
  },
  ko: {
    headline: "브랜드만의 개성을 디자인하세요.",
    body: `정사각 로고는 GPT Image 2.6 Flare에서 ${PRICES.logo}, Nano Banana 2.1에서 ${PRICES.logoAlt}입니다. 조각적인 이니셜, 유쾌한 글자, 기억에 남는 심볼을 만든 뒤 캔버스에서 이미지를 계속 다듬으세요.`,
    create: "내 로고 디자인",
    explore: "스타일 둘러보기",
    gallery: "다른 개성, 다른 로고.",
    galleryBody:
      "이 도구의 모델로 생성한 여덟 가지 오리지널 콘셉트입니다. 방향을 고르고 브랜드 설명을 시작하세요.",
    choose: "이 스타일 선택",
    generated: "생성 모델",
    note: "브랜드 이름과 개성을 담은 짧은 설명으로 시작하세요. 생성된 이미지는 캔버스에서 계속 편집할 수 있습니다.",
  },
} as const satisfies Record<MarketingLocale, unknown>;
