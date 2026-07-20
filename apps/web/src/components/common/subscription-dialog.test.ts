import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

function source(path: string) {
  return readFileSync(resolve(import.meta.dirname, path), "utf8");
}

const dialogSource = source("./subscription-dialog.tsx");
const chooserSource = source("./subscription-plan-chooser.tsx");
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
  assert.match(chooserSource, /mailto:hello@berryon\.art/);
  assert.match(chooserSource, /subscription\.badges\.lowCommitment/);
  assert.match(chooserSource, /subscription\.badges\.bestValue/);
  assert.match(chooserSource, /subscription\.badges\.custom/);
  assert.doesNotMatch(dialogSource, /PlanMatrix|subscription-dialog-comparison/);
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
  assert.match(planSource, /monthlyCredits: 2000/);
  assert.match(planSource, /monthlyCredits: 6000/);
  assert.match(planSource, /monthlyCredits: 10000/);
  assert.match(planSource, /monthlyCredits: 24000/);
  assert.match(planSource, /BERRYON_EARLY_BIRD_DISCOUNT_PERCENT = 20/);
  assert.match(chooserSource, /SUBSCRIPTION_BILLING_INTERVALS\.map/);
  assert.match(chooserSource, /getSubscriptionListMonthlyPriceUsd/);
  assert.match(chooserSource, /getSubscriptionMonthlyPriceUsd/);
  assert.match(priceNoteSource, /getSubscriptionAnnualPriceUsd/);
  assert.match(priceNoteSource, /BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT/);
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

test("all paid account badges collapse to the public PRO identity", () => {
  assert.match(planBadgeSource, /const paid = tier !== "free"/);
  assert.match(planBadgeSource, /const label = paid \? "pro" : "free"/);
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
