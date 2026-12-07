import type { MarketingLocale } from "../../lib/i18n";

export const logoGeneratorCopy = {
  en: {
    headline: "Give your brand a character of its own.",
    body: "Free to try. New accounts get 100 credits once. A square logo is 6 credits on GPT Image 2.5, or 8 on GPT Image 2. Make sculptural initials, playful lettering, or a symbol you remember, then keep editing the image in the canvas.",
    create: "Design my logo",
    explore: "Explore the styles",
    gallery: "Different personalities. Different logos.",
    galleryBody:
      "Eight original concept studies, generated with the models available in this tool. Choose a direction to start your own brand brief.",
    choose: "Choose this style",
    generated: "Generated with",
    note: "Start with a brand name and a few words about its personality. The result is an image you can continue editing in the canvas.",
  },
  "zh-CN": {
    headline: "让品牌，拥有自己的样子。",
    body: "可以免费试用。新账户一次性有 100 积分。方形标志在 GPT Image 2.5 上是 6 积分，GPT Image 2 上是 8 积分。雕塑感字母、趣味字标、让人记住的符号，再把图片带进画布继续改。",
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
    body: "無料で試せます。新規登録で 100 クレジットが一度付きます。正方形のロゴは GPT Image 2.5 で 6 クレジット、GPT Image 2 で 8 クレジットです。彫刻的なイニシャル、遊び心ある文字、記憶に残るシンボルを、キャンバスで引き続き編集できます。",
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
    body: "무료로 체험할 수 있습니다. 새 계정은 100크레딧을 한 번 받습니다. 정사각 로고는 GPT Image 2.5에서 6크레딧, GPT Image 2에서 8크레딧입니다. 조각적인 이니셜, 유쾌한 글자, 기억에 남는 심볼을 만든 뒤 캔버스에서 이미지를 계속 다듬으세요.",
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
