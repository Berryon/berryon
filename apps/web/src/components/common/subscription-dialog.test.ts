import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const dialogSource = readFileSync(
  resolve(import.meta.dirname, "./subscription-dialog.tsx"),
  "utf8",
);
const faqSource = readFileSync(resolve(import.meta.dirname, "./subscription-faq.tsx"), "utf8");
const comparisonSource = readFileSync(
  resolve(import.meta.dirname, "./subscription-dialog-comparison.tsx"),
  "utf8",
);
const planSource = readFileSync(
  resolve(import.meta.dirname, "../../../../../packages/shared/src/config/plans.ts"),
  "utf8",
);
const enCommonSource = readFileSync(
  resolve(import.meta.dirname, "../../locales/en/common.ts"),
  "utf8",
);
const zhCommonSource = readFileSync(
  resolve(import.meta.dirname, "../../locales/zh-CN/common.ts"),
  "utf8",
);
const priceSource = readFileSync(resolve(import.meta.dirname, "./subscription-price.tsx"), "utf8");
const planFeatureSource = readFileSync(
  resolve(import.meta.dirname, "./subscription-plan-feature-label.tsx"),
  "utf8",
);
const priceNoteSource = readFileSync(
  resolve(import.meta.dirname, "./subscription-plan-price-note.tsx"),
  "utf8",
);
const cssSource = readFileSync(resolve(import.meta.dirname, "../../index.css"), "utf8");

test("subscription dialog keeps GPT Image 2 at the shared 8-credit anchor", () => {
  const combinedSource = `${dialogSource}\n${comparisonSource}`;

  assert.match(combinedSource, /GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR/);
  assert.match(combinedSource, /monthlyCredits \/ GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR/);
  assert.match(comparisonSource, /comparisonCreditDelta/);
  assert.match(comparisonSource, /lovartComparison\.credits/);
  assert.match(comparisonSource, /quoteImageCredits/);
  assert.match(comparisonSource, /quoteVideoCredits/);
});

test("Creator uses a paired Lovart comparison fallback without inventing a public tier", () => {
  assert.match(planSource, /lovartComparison: null/);
  assert.doesNotMatch(planSource, /lovartComparisonCredits|lovartComparisonPlanKey/);
  assert.match(comparisonSource, /plan\.lovartComparison/);
  assert.match(comparisonSource, /subscription\.planMatrix\.noDirectComparison/);
  assert.match(enCommonSource, /No direct public tier/);
  assert.match(zhCommonSource, /暂无直接公开对标档位/);
  assert.match(enCommonSource, /creator: "Member"/);
  assert.match(zhCommonSource, /creator: "会员"/);
});

test("subscription dialog renders plans from the shared catalog", () => {
  assert.match(dialogSource, /BERRYON_SUBSCRIPTION_PLANS/);
  assert.match(dialogSource, /FREE_PLAN_CARD/);
  assert.match(dialogSource, /SUBSCRIPTION_DISPLAY_PLANS/);
  assert.match(dialogSource, /PAID_PLAN_FEATURE_KEYS/);
  assert.match(dialogSource, /VALUE_STRIP_KEYS/);
  assert.match(dialogSource, /getPlanEntitlements\(plan\.id\)\.workspaceStorageLimitBytes/);
  assert.match(comparisonSource, /getPlanEntitlements\(plan\.id\)\.workspaceStorageLimitBytes/);
  assert.match(dialogSource, /starter/);
  assert.match(dialogSource, /premiumModels/);
  assert.match(dialogSource, /activeTasks/);
  assert.match(dialogSource, /sameAccess/);
});

test("subscription dialog includes Free without a recommended plan marker", () => {
  assert.match(dialogSource, /function isFreePlan/);
  assert.match(dialogSource, /PLAN_CARD_CLASSES/);
  assert.match(dialogSource, /free: "border-white/);
  assert.match(dialogSource, /creator: "border-white/);
  assert.match(dialogSource, /pro: "border-white/);
  assert.match(dialogSource, /studio: "border-white\/10 bg-\[#09090a\] hover:border-white\/20"/);
  assert.match(dialogSource, /plan\.visual === "pro"/);
  assert.doesNotMatch(dialogSource, /plan\.visual === "pro" \|\| plan\.visual === "studio"/);
  assert.doesNotMatch(dialogSource, /plan\.featured/);
  assert.doesNotMatch(dialogSource, /subscription\.badges\.recommended/);
});

test("subscription dialog is a scrollable modal with a top-up fallback", () => {
  assert.match(dialogSource, /<DialogContent/);
  assert.match(dialogSource, /max-h-\[94vh\]/);
  assert.match(dialogSource, /overflow-y-auto/);
  assert.match(dialogSource, /useSession/);
  assert.match(dialogSource, /location\.pathname === ROUTES\.LOGIN/);
  assert.match(
    dialogSource,
    /navigate\(ROUTES\.LOGIN, \{ state: \{ from: loginReturnLocation \} \}\)/,
  );
  assert.match(dialogSource, /openRechargeDialog/);
  assert.match(dialogSource, /api\.api\.checkout\.subscription\.\$post/);
  assert.match(dialogSource, /window\.location\.assign\(json\.data\.checkoutUrl\)/);
});

test("subscription dialog supports annual billing from the shared catalog", () => {
  assert.match(planSource, /SUBSCRIPTION_BILLING_INTERVALS = \["monthly", "annual"\]/);
  assert.match(planSource, /annualMonthlyPriceUsd: 16/);
  assert.match(planSource, /monthlyPriceUsd: 69/);
  assert.match(planSource, /annualMonthlyPriceUsd: 49/);
  assert.match(planSource, /monthlyPriceUsd: 159/);
  assert.match(planSource, /annualMonthlyPriceUsd: 119/);
  assert.match(planSource, /monthlyCredits: 2000/);
  assert.match(planSource, /monthlyCredits: 6000/);
  assert.match(planSource, /monthlyCredits: 10000/);
  assert.match(planSource, /monthlyCredits: 24000/);
  assert.match(planSource, /BERRYON_EARLY_BIRD_DISCOUNT_PERCENT = 20/);
  assert.match(
    planSource,
    /BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT = BERRYON_EARLY_BIRD_DISCOUNT_PERCENT/,
  );
  assert.match(planSource, /getSubscriptionListMonthlyPriceUsd/);
  assert.match(planSource, /getSubscriptionAnnualPriceUsd/);
  assert.match(planSource, /getSubscriptionDiscountPercent/);

  assert.match(dialogSource, /useState<SubscriptionBillingInterval>\("monthly"\)/);
  assert.match(dialogSource, /function BillingToggle/);
  assert.match(dialogSource, /SUBSCRIPTION_BILLING_INTERVALS\.map/);
  assert.match(dialogSource, /getSubscriptionMonthlyPriceUsd/);
  assert.match(dialogSource, /getSubscriptionListMonthlyPriceUsd/);
  assert.match(priceNoteSource, /getSubscriptionAnnualPriceUsd/);
  assert.match(priceNoteSource, /BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT/);
  assert.match(comparisonSource, /billingInterval: SubscriptionBillingInterval/);
  assert.match(comparisonSource, /getSubscriptionMonthlyPriceUsd/);
  assert.match(enCommonSource, /Save up to 29%/);
  assert.match(enCommonSource, /Beta early-bird/);
  assert.match(enCommonSource, /-\{\{percent\}\}%/);
  assert.match(enCommonSource, /Annual saves/);
  assert.match(enCommonSource, /Best value/);
  assert.match(zhCommonSource, /最高省 29%/);
  assert.match(zhCommonSource, /内测早鸟价/);
  assert.match(zhCommonSource, /-\{\{percent\}\}%/);
  assert.match(zhCommonSource, /年付每年省/);
  assert.match(zhCommonSource, /最划算/);
});

test("subscription prices use compact USD formatting and rolling digits", () => {
  const combinedSource = `${dialogSource}\n${comparisonSource}\n${priceSource}\n${priceNoteSource}`;

  assert.match(priceSource, /function formatUsdAmount/);
  assert.match(priceSource, /minimumFractionDigits: cents === 0 \? 0 : 2/);
  assert.match(priceSource, /function RollingPriceGlyphs/);
  assert.match(priceSource, /berryon-price-roll-char/);
  assert.match(priceSource, /function getCreditValueDiscountPercent/);
  assert.match(priceSource, /plan\.id === "starter"/);
  assert.match(priceSource, /priceUsd \/ monthlyCredits/);
  assert.match(priceSource, /if \(priceUsd !== null && discountPercent <= 0\) return null/);
  assert.match(dialogSource, /<PlanCreditPill/);
  assert.match(dialogSource, /line-through/);
  assert.match(priceNoteSource, /Sparkle/);
  assert.match(priceNoteSource, /earlyAccessBadge/);
  assert.match(priceNoteSource, /earlyBirdDiscount/);
  assert.match(priceNoteSource, /earlyBirdAnnualSavings/);
  assert.match(priceNoteSource, /annualBilling/);
  assert.match(planFeatureSource, /maxActiveGenerationTasks/);
  assert.match(planFeatureSource, /subscription\.planFeatures/);
  assert.match(planFeatureSource, /activeTaskCount/);
  assert.match(enCommonSource, /\{\{percent\}\}% off/);
  assert.match(zhCommonSource, /省 \{\{percent\}\}%/);
  assert.match(cssSource, /@keyframes berryon-price-roll/);
  assert.match(cssSource, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(combinedSource, /formatCurrency/);
  assert.doesNotMatch(combinedSource, /US\$/);
});

test("subscription plan cards keep comparison slots aligned", () => {
  assert.match(dialogSource, /flex h-7 items-start justify-between/);
  assert.match(dialogSource, /mt-3 flex h-7 items-center gap-2/);
  assert.match(dialogSource, /mt-3 h-\[58px\]/);
  assert.match(dialogSource, /flex h-16 flex-wrap items-end/);
  assert.match(priceNoteSource, /min-h-\[88px\]/);
});

test("subscription dialog starts with plans and keeps the rest compact", () => {
  assert.match(dialogSource, /max-w-\[1320px\]/);
  assert.match(dialogSource, /space-y-8/);
  assert.match(dialogSource, /bg-\[#050506\]/);
  assert.match(
    dialogSource,
    /aria-label=\{t\("subscription\.sections\.plans\.title"\)\}[\s\S]*<SubscriptionPlanCard[\s\S]*<ValueStrip[\s\S]*<EnterpriseContactCard[\s\S]*subscription\.sections\.planMatrix[\s\S]*<PlanMatrix[\s\S]*<SubscriptionFaq/,
  );
  assert.match(dialogSource, /<EnterpriseContactCard/);
  assert.match(comparisonSource, /export function PlanMatrix/);
  assert.doesNotMatch(dialogSource, /<LovartComparison/);
  assert.doesNotMatch(comparisonSource, /export function LovartComparison/);
  assert.doesNotMatch(dialogSource, /<MemberComparison/);
  assert.doesNotMatch(comparisonSource, /export function MemberComparison/);
  assert.doesNotMatch(
    `${dialogSource}\n${comparisonSource}`,
    /text-primary|bg-primary|border-primary/,
  );
});

test("subscription plan matrix keeps competitor references condensed", () => {
  assert.match(comparisonSource, /FREE_MATRIX_PLAN/);
  assert.match(comparisonSource, /sameTierAdvantage/);
  assert.match(comparisonSource, /MATRIX_PLANS/);
  assert.doesNotMatch(comparisonSource, /BERRYON_NANO_BANANA_2_1K_CREDITS/);
  assert.doesNotMatch(comparisonSource, /key: "modelAccess"/);
  assert.doesNotMatch(comparisonSource, /key: "bestFor"/);
  assert.doesNotMatch(
    comparisonSource,
    /lovartGptImage2|lovartNanoBanana|lovartSeedance|lovartPlanValue|lovartPlans|notCompared/,
  );

  assert.match(enCommonSource, /sameTierAdvantage: "Lovart"/);
  assert.match(zhCommonSource, /sameTierAdvantage: "Lovart"/);
  assert.doesNotMatch(enCommonSource, /Same-tier output advantage/);
  assert.doesNotMatch(zhCommonSource, /同档位产出优势/);
  for (const source of [enCommonSource, zhCommonSource]) {
    assert.equal(source.match(/Lovart/g)?.length, 1);
    assert.doesNotMatch(
      source,
      /At the same public price tier|同样公开档位下|Lovart GPT Image 2|Lovart Nano Banana|Lovart Seedance|Lovart 参照档位|lovartPlans|lovartPlanValue/,
    );
  }
});

test("subscription FAQ covers operational buying questions", () => {
  assert.match(dialogSource, /<SubscriptionFaq \/>/);
  assert.match(faqSource, /export function SubscriptionFaq/);
  assert.match(faqSource, /Accordion/);
  assert.match(faqSource, /FAQ_KEYS = \[/);
  assert.match(faqSource, /"monthlyCredits"/);
  assert.match(faqSource, /"modelAccess"/);
  assert.match(faqSource, /"activeTasks"/);
  assert.match(faqSource, /"topUps"/);
  assert.match(faqSource, /"storage"/);
  assert.match(faqSource, /"planChanges"/);
  assert.match(faqSource, /getPlanEntitlements\("free"\)\.maxActiveGenerationTasks/);
  assert.match(faqSource, /getPlanEntitlements\("starter"\)\.maxActiveGenerationTasks/);
  assert.match(faqSource, /getPlanEntitlements\("pro"\)\.maxActiveGenerationTasks/);
  assert.match(faqSource, /getPlanEntitlements\("studio"\)\.maxActiveGenerationTasks/);
  assert.match(enCommonSource, /What happens to monthly credits/);
  assert.match(enCommonSource, /Queued and running generations both count as active tasks/);
  assert.match(enCommonSource, /top-up credits stay separate until spent/i);
  assert.match(zhCommonSource, /月度算力怎么刷新/);
  assert.match(zhCommonSource, /排队中和运行中的生成都会算作活跃任务/);
  assert.match(zhCommonSource, /充值包算力会单独保留/);
});

test("subscription copy is user-facing in both locales", () => {
  for (const source of [enCommonSource, zhCommonSource]) {
    assert.match(source, /sections/);
    assert.match(source, /planMatrix/);
    assert.match(source, /valueStrip/);
    assert.match(source, /faq/);
  }

  assert.match(enCommonSource, /Lovart/);
  assert.match(enCommonSource, /GPT Image 2/);
  assert.match(enCommonSource, /Nano Banana Pro/);
  assert.match(enCommonSource, /Seedance 2\.0/);
  assert.match(enCommonSource, /Plans for image and video work/);
  assert.match(enCommonSource, /Basic trial access/);
  assert.match(enCommonSource, /Premium model access/);
  assert.match(enCommonSource, /Active generation limit: \{\{count\}\}/);
  assert.match(enCommonSource, /Beta early-bird/);
  assert.match(enCommonSource, /Annual saves \{\{savings\}\}\/yr/);
  assert.match(enCommonSource, /Workspace storage/);
  assert.match(enCommonSource, /What each plan covers/);
  assert.match(enCommonSource, /Same Premium model access/);
  assert.match(enCommonSource, /Custom credits, onboarding, and support for teams/);
  assert.doesNotMatch(
    enCommonSource,
    /Anchor model|8-credit reference|Cost logic|Why Berryon can be cheaper|What plans mean|Cost table × shared rate/,
  );
  assert.doesNotMatch(
    enCommonSource,
    /Claude 3\.5 Sonnet|Llama 3|GPT-4|Pro and Studio get higher priority|Higher priority on Pro and Studio/,
  );
  assert.match(zhCommonSource, /GPT Image 2/);
  assert.match(zhCommonSource, /Nano Banana Pro/);
  assert.match(zhCommonSource, /Seedance 2\.0/);
  assert.match(zhCommonSource, /选择你的创作档位/);
  assert.match(zhCommonSource, /基础试用/);
  assert.match(zhCommonSource, /高级模型权限/);
  assert.match(zhCommonSource, /最多 \{\{count\}\} 个同时进行的生成任务/);
  assert.match(zhCommonSource, /内测早鸟价/);
  assert.match(zhCommonSource, /年付省 \{\{savings\}\}\/年/);
  assert.match(zhCommonSource, /工作区存储/);
  assert.match(zhCommonSource, /每档大约能做什么/);
  assert.match(zhCommonSource, /高级模型权限一致/);
  assert.match(zhCommonSource, /为团队定制算力/);
  assert.doesNotMatch(
    zhCommonSource,
    /锚点模型|8 算力参照物|成本优势|为什么 Berryon 可以更便宜|会员制的本质|成本表 × 统一倍率/,
  );
  assert.doesNotMatch(
    zhCommonSource,
    /Claude 3\.5 Sonnet|Llama 3|GPT-4|Pro 和 Studio 在高峰期优先级更高/,
  );
});
