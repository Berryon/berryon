import type { MarketingLocale } from "../../lib/i18n";

type ToolPageSectionsCopy = {
  limits: string;
  limitsTitle: string;
  steps: string;
  stepsTitle: string;
  useCases: string;
  useCasesTitle: string;
};

type ToolPageFaqCopy = {
  body: (primaryKeyword: string) => string;
  title: (pageTitle: string) => string;
};

export const toolPageSectionsCopy = {
  en: {
    limits: "Quality Review",
    limitsTitle: "What to check in this output.",
    steps: "Workflow",
    stepsTitle: "How to get a usable first result.",
    useCases: "Use Cases",
    useCasesTitle: "Where this tool actually helps.",
  },
  "zh-CN": {
    limits: "结果检查",
    limitsTitle: "这类输出需要重点看哪里。",
    steps: "生成流程",
    stepsTitle: "怎样得到可用的第一版结果。",
    useCases: "使用场景",
    useCasesTitle: "这个工具真正有用的地方。",
  },
  ja: {
    limits: "品質確認",
    limitsTitle: "この出力で確認するところ。",
    steps: "ワークフロー",
    stepsTitle: "使える最初の結果を作る手順。",
    useCases: "用途",
    useCasesTitle: "このツールが実際に役立つ場面。",
  },
  ko: {
    limits: "품질 확인",
    limitsTitle: "이 결과에서 확인할 부분.",
    steps: "작업 흐름",
    stepsTitle: "쓸 수 있는 첫 결과를 얻는 방법.",
    useCases: "사용 사례",
    useCasesTitle: "이 도구가 실제로 도움이 되는 상황.",
  },
} as const satisfies Record<MarketingLocale, ToolPageSectionsCopy>;

// FAQ headings reuse only the tool name, not an H1 subtitle after a colon.
const faqHeadline = (pageTitle: string) => pageTitle.split(/[:：]/)[0].trim();

export const toolPageFaqCopy = {
  en: {
    title: (pageTitle) => `${faqHeadline(pageTitle)} checks before you generate.`,
    body: (primaryKeyword) =>
      `Use these answers to decide whether this ${primaryKeyword} workflow fits the source image, rights, and output review you need.`,
  },
  "zh-CN": {
    title: (pageTitle) => `${faqHeadline(pageTitle)} 生成前要确认的问题。`,
    body: (primaryKeyword) =>
      `这些回答只围绕当前 ${primaryKeyword} 场景：源图是否合适、权限是否清楚、结果要检查哪里。`,
  },
  ja: {
    title: (pageTitle) => `${faqHeadline(pageTitle)}を生成前に確認すること。`,
    body: (primaryKeyword) =>
      `${primaryKeyword}の入力画像、権利、出力確認に必要な判断だけをまとめています。`,
  },
  ko: {
    title: (pageTitle) => `${faqHeadline(pageTitle)} 생성 전에 확인할 점.`,
    body: (primaryKeyword) =>
      `${primaryKeyword} 작업에 맞는 원본 이미지, 권한, 결과 검수 포인트만 정리합니다.`,
  },
} as const satisfies Record<MarketingLocale, ToolPageFaqCopy>;

export function resolveToolPageFaqCopy(
  locale: MarketingLocale,
  page: {
    faqBody?: string;
    faqTitle?: string;
    primaryKeyword: string;
    title: string;
  },
) {
  const copy = toolPageFaqCopy[locale];
  return {
    body: page.faqBody ?? copy.body(page.primaryKeyword),
    title: page.faqTitle ?? copy.title(page.title),
  };
}
