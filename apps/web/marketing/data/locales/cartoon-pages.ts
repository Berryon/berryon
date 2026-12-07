import type { MarketingLocale } from "../../lib/i18n";

export const sectionCopy = {
  en: {
    examples: "STYLE EXAMPLES",
    how: "HOW IT WORKS",
    howTitle: "One photo, one fixed style.",
    result: "RESULT",
    rule: "STYLE RULE",
  },
  "zh-CN": {
    examples: "风格示例",
    how: "使用方法",
    howTitle: "一张照片，一个明确方向。",
    result: "结果",
    rule: "风格规则",
  },
  ja: {
    examples: "スタイル作例",
    how: "使い方",
    howTitle: "写真1枚、明確な表現。",
    result: "結果",
    rule: "スタイルルール",
  },
  ko: {
    examples: "스타일 예시",
    how: "사용 방법",
    howTitle: "사진 한 장, 하나의 명확한 방향.",
    result: "결과",
    rule: "스타일 규칙",
  },
} as const satisfies Record<MarketingLocale, Record<string, string>>;

export const hubCopy = {
  en: {
    seoTitle: "Photo to Cartoon AI Styles | Anime, Comic & Claymation | Berryon",
    seoDescription:
      "Choose a focused AI style for your photo: polished anime, Western comic art, or handmade claymation.",
    eyebrow: "PHOTO TO CARTOON",
    title: "Choose the kind of cartoon you want.",
    body: "Anime, Western comic art, and claymation do not belong in one preset menu. Each direction now has its own examples, fixed treatment, and upload tool.",
    cardCta: "Open tool",
    note: "Three distinct styles. Upload a photo; there is no preset menu and no prompt to write.",
  },
  "zh-CN": {
    seoTitle: "照片转卡通 AI 风格 | 动漫、欧美漫画与黏土动画 | Berryon",
    seoDescription: "选择明确的照片卡通方向：成熟动漫、欧美漫画或手工黏土动画。",
    eyebrow: "照片转卡通",
    title: "先选清楚，你想要哪一种卡通。",
    body: "动漫、欧美漫画和黏土动画不应该塞进同一个 preset 菜单。现在每种方向都有自己的案例、固定风格和上传工具。",
    cardCta: "打开工具",
    note: "三种完全不同的风格。不选 preset，也不用写提示词。",
  },
  ja: {
    seoTitle: "写真をカートゥーン化 | アニメ・コミック・クレイ | Berryon",
    seoDescription:
      "アニメ、欧米コミック、クレイアニメから、写真に合う明確なAIスタイルを選べます。",
    eyebrow: "写真をカートゥーン化",
    title: "欲しいカートゥーン表現を、先に選ぶ。",
    body: "アニメ、欧米コミック、クレイアニメを一つのプリセット一覧にまとめず、それぞれ専用の作例と生成ツールを用意しました。",
    cardCta: "ツールを開く",
    note: "3つの異なる表現。プリセット選択も文章入力も不要です。",
  },
  ko: {
    seoTitle: "사진 카툰 변환 | 애니메이션, 코믹, 클레이메이션 | Berryon",
    seoDescription:
      "애니메이션, 서양 코믹, 수제 클레이메이션 중 사진에 맞는 분명한 AI 스타일을 고르세요.",
    eyebrow: "사진을 카툰으로",
    title: "원하는 카툰 스타일을 먼저 고르세요.",
    body: "애니메이션, 서양 코믹과 클레이메이션을 하나의 프리셋 목록에 섞지 않고 각각의 예시와 전용 생성 도구로 나눴습니다.",
    cardCta: "도구 열기",
    note: "서로 다른 세 가지 스타일. 프리셋과 프롬프트가 필요 없습니다.",
  },
} as const satisfies Record<MarketingLocale, Record<string, string>>;
