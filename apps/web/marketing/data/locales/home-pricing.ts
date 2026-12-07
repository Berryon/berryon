import type { MarketingLocale } from "../../lib/i18n";

type HomePricingCopy = {
  heading: string;
  description: string;
  from: string;
  creditPackTitle: string;
  oneTime: string;
  permanentCredits: (credits: string) => string;
  noRenewal: string;
  creditPackLimit: string;
  creditPackAction: string;
  subscriptionTitle: string;
  perMonth: string;
  monthlyCredits: (credits: string) => string;
  memberBenefits: string;
  subscriptionTerms: string;
  subscriptionAction: string;
  signupNote: (credits: string) => string;
  earlyBirdNote: (discount: string) => string;
};

export const homePricingCopy: Record<MarketingLocale, HomePricingCopy> = {
  en: {
    heading: "Buy as you go, or subscribe to keep creating",
    description: "Credit packs are permanent. Subscriptions add credits each month.",
    from: "From",
    creditPackTitle: "One-time credits",
    oneTime: "one-time payment",
    permanentCredits: (credits) => `${credits} permanent credits`,
    noRenewal: "No subscription or automatic renewal.",
    creditPackLimit: "Adds to your balance; every model is available with credits.",
    creditPackAction: "Explore credit packs",
    subscriptionTitle: "Monthly membership",
    perMonth: "/ month",
    monthlyCredits: (credits) => `${credits} credits each month`,
    memberBenefits: "More workspace storage and higher concurrency.",
    subscriptionTerms: "Billed and renewed monthly. Cancel anytime.",
    subscriptionAction: "Compare subscriptions",
    signupNote: (credits) => `Sign up to try Berryon with ${credits} free permanent credits.`,
    earlyBirdNote: (discount) => `Current prices include the ${discount} early-bird discount.`,
  },
  "zh-CN": {
    heading: "按需购买，或订阅持续创作",
    description: "按你的创作节奏，选择合适的付费方式。",
    from: "起价",
    creditPackTitle: "一次性算力包",
    oneTime: "一次性付款",
    permanentCredits: (credits) => `${credits} 永久算力`,
    noRenewal: "无需订阅，不会自动续费。",
    creditPackLimit: "补充算力余额；所有模型均按算力使用。",
    creditPackAction: "查看算力包",
    subscriptionTitle: "月度会员",
    perMonth: "/ 月",
    monthlyCredits: (credits) => `每月 ${credits} 算力`,
    memberBenefits: "更多工作区存储和更高并行任务。",
    subscriptionTerms: "按月扣费并自动续订，可随时取消。",
    subscriptionAction: "比较订阅方案",
    signupNote: (credits) => `注册即送 ${credits} 永久算力，先试用再决定。`,
    earlyBirdNote: (discount) => `当前价格已包含 ${discount} 早鸟优惠。`,
  },
  ja: {
    heading: "必要な分だけ購入、またはサブスクで創作を続ける",
    description: "創作のペースに合った支払い方法を選べます。",
    from: "最低価格",
    creditPackTitle: "買い切りクレジット",
    oneTime: "一回払い",
    permanentCredits: (credits) => `有効期限のない ${credits} クレジット`,
    noRenewal: "サブスク不要。自動更新はありません。",
    creditPackLimit: "残高を追加します。すべてのモデルはクレジットで利用できます。",
    creditPackAction: "クレジットパックを見る",
    subscriptionTitle: "月額メンバーシップ",
    perMonth: "/ 月",
    monthlyCredits: (credits) => `毎月 ${credits} クレジット`,
    memberBenefits: "より多くのストレージとより高い同時実行数。",
    subscriptionTerms: "毎月請求・自動更新。いつでも解約できます。",
    subscriptionAction: "サブスクプランを比較",
    signupNote: (credits) => `登録すると、有効期限のない無料 ${credits} クレジットで試せます。`,
    earlyBirdNote: (discount) => `現在の価格には早期割引 ${discount} が含まれています。`,
  },
  ko: {
    heading: "필요할 때 구매하거나, 구독으로 꾸준히 창작하세요",
    description: "창작 주기에 맞는 결제 방식을 선택하세요.",
    from: "시작 가격",
    creditPackTitle: "일회성 크레딧",
    oneTime: "일회성 결제",
    permanentCredits: (credits) => `유효기간 없는 ${credits} 크레딧`,
    noRenewal: "구독이나 자동 갱신이 없습니다.",
    creditPackLimit: "잔액을 충전하며, 모든 모델은 크레딧으로 이용할 수 있습니다.",
    creditPackAction: "크레딧 팩 보기",
    subscriptionTitle: "월간 멤버십",
    perMonth: "/ 월",
    monthlyCredits: (credits) => `매월 ${credits} 크레딧`,
    memberBenefits: "더 많은 저장 공간과 더 높은 동시 작업 수.",
    subscriptionTerms: "매월 결제 및 자동 갱신. 언제든 취소할 수 있습니다.",
    subscriptionAction: "구독 플랜 비교",
    signupNote: (credits) =>
      `가입하면 유효기간 없는 무료 ${credits} 크레딧으로 체험할 수 있습니다.`,
    earlyBirdNote: (discount) => `현재 가격에는 ${discount} 얼리버드 할인이 포함되어 있습니다.`,
  },
};
