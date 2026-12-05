import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

function source(path: string) {
  return readFileSync(resolve(import.meta.dirname, path), "utf8");
}

const dialogSource = source("./subscription-dialog.tsx");
const comparisonSource = source("./subscription-dialog-comparison.tsx");
const chooserSource = source("./subscription-plan-chooser.tsx");
const supportingSource = source("./subscription-plan-supporting.tsx");
const presentationSource = source("./subscription-plan-presentation.ts");
const faqSource = source("./subscription-faq.tsx");
const priceSource = source("./subscription-price.tsx");
const priceNoteSource = source("./subscription-plan-price-note.tsx");
const planStatSource = source("./subscription-plan-stat.tsx");
const planBadgeSource = source("../layout/plan-badge.tsx");
const billingTabSource = source("../settings/tabs/billing-tab.tsx");
const planSource = source("../../../../../packages/shared/src/config/plans.ts");
const enCommonSource = source("../../locales/en/common.ts");
const zhCommonSource = source("../../locales/zh-CN/common.ts");
const cssSource = source("../../index.css");

test("public subscription presentation keeps Starter fixed and groups legacy tiers under Pro", () => {
  assert.match(presentationSource, /requirePlan\("starter"\)/);
  assert.match(presentationSource, /requirePlan\("creator"\)/);
  assert.match(presentationSource, /requirePlan\("pro"\)/);
  assert.match(presentationSource, /requirePlan\("studio"\)/);
  assert.match(presentationSource, /DEFAULT_PRO_CAPACITY_PLAN_ID[^=]*= "pro"/);
  assert.match(presentationSource, /return tier !== "starter"/);

  assert.match(enCommonSource, /name: "Pro · 6K"/);
  assert.match(enCommonSource, /name: "Pro · 10K"/);
  assert.match(enCommonSource, /name: "Pro · 24K"/);
  assert.match(zhCommonSource, /name: "Pro · 6K"/);
  assert.doesNotMatch(enCommonSource, /creator:\s*\{\s*name: "Creator"/);
  assert.doesNotMatch(zhCommonSource, /studio:\s*\{\s*name: "Studio"/);
});

test("plan chooser renders two purchasable families plus Enterprise", () => {
  assert.match(chooserSource, /<StarterPlanCard/);
  assert.match(chooserSource, /<ProPlanCard/);
  assert.match(chooserSource, /<EnterpriseContactCard/);
  assert.match(chooserSource, /lg:grid-cols-3/);
  assert.match(supportingSource, /mailto:hello@berryon\.ai/);
  assert.match(chooserSource, /subscription\.badges\.lowCommitment/);
  assert.match(chooserSource, /subscription\.badges\.bestValue/);
  assert.match(supportingSource, /subscription\.badges\.custom/);
  assert.match(dialogSource, /<PlanMatrix/);
  assert.match(dialogSource, /subscription-dialog-comparison/);
});

test("pricing copy matches the credit-only model access configuration", () => {
  // PAID_REQUIRED_MODEL_IDS is intentionally empty: credits, not plans, gate models.
  assert.match(planSource, /PAID_REQUIRED_MODEL_IDS = \[\] as const/);
  assert.doesNotMatch(
    enCommonSource,
    /Premium model access|Premium models stay locked|member models/i,
  );
  assert.doesNotMatch(zhCommonSource, /高级模型权限|会员模型|高级模型保持锁定/);
  assert.match(enCommonSource, /All models with credits/);
  assert.match(zhCommonSource, /全部模型 · 按算力使用/);
});

test("subscription comparison table is retained without Lovart competitor copy", () => {
  assert.match(comparisonSource, /monthlyPrice/);
  assert.match(comparisonSource, /unitPrice/);
  assert.match(comparisonSource, /monthlyCredits/);
  assert.match(comparisonSource, /workspaceStorage/);
  assert.match(comparisonSource, /activeTasks/);
  assert.match(comparisonSource, /modelAccess/);
  assert.match(comparisonSource, /standardImageOutput/);
  assert.match(comparisonSource, /nanoBananaPro/);
  assert.match(comparisonSource, /seedance2/);
  assert.doesNotMatch(comparisonSource, /Lovart|lovart|sameTierAdvantage|comparisonCreditDelta/);
  assert.doesNotMatch(enCommonSource, /Lovart|sameTierAdvantage|noDirectComparison|advantageValue/);
  assert.doesNotMatch(zhCommonSource, /Lovart|sameTierAdvantage|noDirectComparison|advantageValue/);
});

test("subscription plans use distinct Free, Starter, and Pro visual tones", () => {
  assert.match(comparisonSource, /type MatrixTone = "free" \| "starter" \| "pro"/);
  assert.match(comparisonSource, /plan\.id === "starter" \? "starter" : "pro"/);
  assert.match(comparisonSource, /MATRIX_TONE_STYLES/);
  assert.match(comparisonSource, /#a9d8ff/);
  assert.match(comparisonSource, /#f2dc98/);
  assert.match(chooserSource, /#8ecbff/);
  assert.match(chooserSource, /#e8cf79/);
  assert.match(comparisonSource, /getSubscriptionMonthlyPriceUsd[^;]*plan\.monthlyCredits/s);
});

test("Pro capacity is an accessible three-node slider backed by fixed plan IDs", () => {
  assert.match(chooserSource, /type="range"/);
  assert.match(chooserSource, /max=\{PRO_CAPACITY_PLANS\.length - 1\}/);
  assert.match(chooserSource, /step=\{1\}/);
  assert.match(chooserSource, /aria-valuetext/);
  assert.match(chooserSource, /onPlanChange\(nextPlan\.id as ProCapacityPlanId\)/);
  assert.match(chooserSource, /PRO_CAPACITY_PLANS\.map/);
  assert.match(cssSource, /\.berryon-plan-capacity-slider/);
  assert.match(cssSource, /--berryon-slider-progress/);
  assert.match(cssSource, /focus-visible/);
});

test("selected capacity updates price, credits, output, concurrency, and storage", () => {
  assert.match(chooserSource, /getSubscriptionMonthlyPriceUsd\(plan, billingInterval\)/);
  assert.match(chooserSource, /plan\.monthlyCredits \/ GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR/);
  assert.match(chooserSource, /maxActiveGenerationTasks/);
  assert.match(chooserSource, /workspaceStorageLimitBytes/);
  assert.match(chooserSource, /subscription\.planStats\.activeTasks/);
  assert.match(chooserSource, /<PlanCreditPill/);
  assert.match(planStatSource, /key=\{value\}/);
  assert.match(planStatSource, /berryon-price-roll-char/);
  assert.match(priceSource, /function RollingPriceGlyphs/);
  assert.match(cssSource, /@keyframes berryon-price-roll/);
  assert.match(cssSource, /prefers-reduced-motion: reduce/);
});

test("annual and monthly choices still use shared list prices and early-bird math", () => {
  assert.match(planSource, /SUBSCRIPTION_BILLING_INTERVALS = \["monthly", "annual"\]/);
  assert.match(planSource, /monthlyCredits: BERRYON_PLAN_ENTITLEMENTS\.starter\.monthlyCredits/);
  assert.match(planSource, /monthlyCredits: BERRYON_PLAN_ENTITLEMENTS\.creator\.monthlyCredits/);
  assert.match(planSource, /monthlyCredits: BERRYON_PLAN_ENTITLEMENTS\.pro\.monthlyCredits/);
  assert.match(planSource, /monthlyCredits: BERRYON_PLAN_ENTITLEMENTS\.studio\.monthlyCredits/);
  assert.match(planSource, /BERRYON_EARLY_BIRD_DISCOUNT_PERCENT = 20/);
  assert.match(chooserSource, /SUBSCRIPTION_BILLING_INTERVALS\.map/);
  assert.match(chooserSource, /getSubscriptionListMonthlyPriceUsd/);
  assert.match(chooserSource, /getSubscriptionMonthlyPriceUsd/);
  assert.match(chooserSource, /BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT/);
  assert.match(chooserSource, /subscription\.billing\.earlyBirdPrice/);
  assert.match(comparisonSource, /getSubscriptionListMonthlyPriceUsd/);
  assert.match(comparisonSource, /subscription\.billing\.earlyBirdPrice/);
  assert.match(priceNoteSource, /getSubscriptionAnnualPriceUsd/);
});

test("checkout keeps the existing tier and interval contract", () => {
  assert.match(dialogSource, /useSession/);
  assert.match(dialogSource, /location\.pathname === ROUTES\.LOGIN/);
  assert.match(dialogSource, /api\.api\.checkout\.subscription\.\$post/);
  assert.match(dialogSource, /tier: plan\.tier/);
  assert.match(dialogSource, /interval: billingInterval/);
  assert.match(dialogSource, /window\.location\.assign\(json\.data\.checkoutUrl\)/);
  assert.match(dialogSource, /<SubscriptionPlanChooser/);
  assert.match(dialogSource, /preferredPlanId/);
  assert.match(dialogSource, /preferredBillingInterval/);
});

test("subscription dialog stays above canvas-owned panels", () => {
  assert.match(dialogSource, /style=\{\{ zIndex: 600 \}\}/);
});

test("account badges distinguish Free, Starter, and Pro identities", () => {
  assert.match(
    planBadgeSource,
    /tier === "free" \? "free" : tier === "starter" \? "starter" : "pro"/,
  );
  assert.match(cssSource, /\.berryon-plan-badge--free/);
  assert.match(cssSource, /\.berryon-plan-badge--starter/);
  assert.match(cssSource, /\.berryon-plan-badge--pro/);
  assert.match(billingTabSource, /common:subscription\.plans\.\$\{planTier\}\.name/);
  assert.match(billingTabSource, /activePlan[^\n]*tier: exactPlanName/);
});

test("FAQ describes capacity limits without claiming self-serve switching", () => {
  assert.match(faqSource, /getPlanEntitlements\("creator"\)/);
  assert.match(faqSource, /getPlanEntitlements\("pro"\)/);
  assert.match(faqSource, /getPlanEntitlements\("studio"\)/);
  assert.match(enCommonSource, /Pro 6K, Pro 10K, and Pro 24K/);
  assert.match(zhCommonSource, /Pro 6K、Pro 10K、Pro 24K/);
  assert.match(enCommonSource, /Self-serve capacity changes are not available yet/);
  assert.match(zhCommonSource, /暂时还不支持自助切换容量/);
});
