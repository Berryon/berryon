import type { MarketingLocale } from "../../lib/i18n";

export const commonCopy = {
  en: {
    nav: {
      homeLabel: "Berryon home",
      skipToContent: "Skip to main content",
      mobileLabel: "Marketing sections",
      openCanvas: "Get started",
      languageLabel: "Language",
      switchLanguage: "中文",
      switchLanguageLabel: "Switch language",
    },
    footer: {
      homeLabel: "Berryon footer home",
      tagline: "Make it, then keep changing it.",
      cta: "Get started",
      navigationLabel: "Footer navigation",
      rights: "(c) 2026 DUMBOTECH LTD. All rights reserved.",
      note: "An AI canvas with a design agent for brand and product visuals. Operated by DUMBOTECH LTD.",
    },
    socialImageAlt:
      "Berryon AI canvas and design agent: a selected product reference, a lifestyle image and a conversation in one example workspace",
    links: {
      openCanvas: "Get started",
      openInBerryon: "Open in Berryon",
      openInCanvas: "Open in canvas",
      openRoute: "Open route",
      browsePromptLibrary: "Browse prompt library",
      promptLibrary: "Prompt library",
      seeExamples: "See examples",
    },
  },
  "zh-CN": {
    nav: {
      homeLabel: "Berryon 首页",
      skipToContent: "跳到正文",
      mobileLabel: "营销站导航",
      openCanvas: "开始创作",
      languageLabel: "语言",
      switchLanguage: "EN",
      switchLanguageLabel: "切换语言",
    },
    footer: {
      homeLabel: "Berryon 页脚首页",
      tagline: "先做出来，再继续改。",
      cta: "开始创作",
      navigationLabel: "页脚导航",
      rights: "(c) 2026 DUMBOTECH LTD. 保留所有权利。",
      note: "融合设计 Agent 的 AI 创作画布，用于品牌与产品视觉。由 DUMBOTECH LTD 运营。",
    },
    socialImageAlt:
      "Berryon AI 画布与设计 Agent：同一示意工作区内展示选中的产品参考图、使用场景图和对话",
    links: {
      openCanvas: "开始创作",
      openInBerryon: "在 Berryon 中打开",
      openInCanvas: "在画布中打开",
      openRoute: "打开页面",
      browsePromptLibrary: "浏览提示词库",
      promptLibrary: "提示词库",
      seeExamples: "查看示例",
    },
  },
  ja: {
    nav: {
      homeLabel: "Berryon ホーム",
      skipToContent: "本文へスキップ",
      mobileLabel: "マーケティングナビゲーション",
      openCanvas: "はじめる",
      languageLabel: "言語",
      switchLanguage: "言語",
      switchLanguageLabel: "言語を切り替える",
    },
    footer: {
      homeLabel: "Berryon フッターホーム",
      tagline: "つくって、そのまま直せる。",
      cta: "はじめる",
      navigationLabel: "フッターナビゲーション",
      rights: "(c) 2026 DUMBOTECH LTD. All rights reserved.",
      note: "ブランドと商品ビジュアルのための、デザインエージェントを備えたAIキャンバス。運営は DUMBOTECH LTD。",
    },
    socialImageAlt:
      "Berryon のAIキャンバスとデザインエージェント：選択した商品リファレンス、使用シーン画像、対話を同じワークスペースに配置した例",
    links: {
      openCanvas: "はじめる",
      openInBerryon: "Berryon で開く",
      openInCanvas: "キャンバスで開く",
      openRoute: "ページを開く",
      browsePromptLibrary: "プロンプトライブラリを見る",
      promptLibrary: "プロンプトライブラリ",
      seeExamples: "例を見る",
    },
  },
  ko: {
    nav: {
      homeLabel: "Berryon 홈",
      skipToContent: "본문으로 건너뛰기",
      mobileLabel: "마케팅 내비게이션",
      openCanvas: "시작하기",
      languageLabel: "언어",
      switchLanguage: "언어",
      switchLanguageLabel: "언어 전환",
    },
    footer: {
      homeLabel: "Berryon 푸터 홈",
      tagline: "만들고, 이어서 고칩니다.",
      cta: "시작하기",
      navigationLabel: "푸터 내비게이션",
      rights: "(c) 2026 DUMBOTECH LTD. All rights reserved.",
      note: "브랜드와 상품 비주얼을 위한 디자인 에이전트가 내장된 AI 캔버스. 운영: DUMBOTECH LTD.",
    },
    socialImageAlt:
      "Berryon AI 캔버스와 디자인 에이전트: 선택한 상품 참고 이미지, 라이프스타일 이미지와 대화를 한곳에 배치한 작업 공간 예시",
    links: {
      openCanvas: "시작하기",
      openInBerryon: "Berryon에서 열기",
      openInCanvas: "캔버스에서 열기",
      openRoute: "페이지 열기",
      browsePromptLibrary: "프롬프트 라이브러리 보기",
      promptLibrary: "프롬프트 라이브러리",
      seeExamples: "예시 보기",
    },
  },
} as const satisfies Record<MarketingLocale, unknown>;
