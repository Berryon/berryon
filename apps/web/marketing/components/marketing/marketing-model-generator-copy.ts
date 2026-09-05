import type { MarketingLocale } from "../../lib/i18n";

export const modelGeneratorCopy = {
  en: {
    aspectRatio: "Aspect ratio",
    console: "Model generator",
    credits: "Estimated credits",
    examples: "Prompt examples",
    generate: "Generate",
    prompt: "Prompt",
    signIn: "Sign in to generate",
  },
  "zh-CN": {
    aspectRatio: "画面比例",
    console: "模型生成器",
    credits: "预估点数",
    examples: "示例提示词",
    generate: "生成",
    prompt: "提示词",
    signIn: "登录后生成",
  },
  ja: {
    aspectRatio: "アスペクト比",
    console: "モデル生成",
    credits: "推定クレジット",
    examples: "プロンプト例",
    generate: "生成",
    prompt: "プロンプト",
    signIn: "ログインして生成",
  },
  ko: {
    aspectRatio: "화면 비율",
    console: "모델 생성기",
    credits: "예상 크레딧",
    examples: "프롬프트 예시",
    generate: "생성",
    prompt: "프롬프트",
    signIn: "로그인 후 생성",
  },
} as const satisfies Record<MarketingLocale, Record<string, string>>;
