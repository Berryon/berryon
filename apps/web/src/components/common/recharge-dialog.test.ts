import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const dialogSource = readFileSync(resolve(import.meta.dirname, "./recharge-dialog.tsx"), "utf8");
const packageCardSource = readFileSync(
  resolve(import.meta.dirname, "./recharge-package-card.tsx"),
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

test("recharge dialog places payment methods first in FAQ", () => {
  assert.match(dialogSource, /const FAQ_KEYS = \[\s*"paymentMethods",/);
  assert.match(dialogSource, /"membershipBenefits"/);
});

test("recharge dialog does not fetch private user data while signed out", () => {
  assert.match(dialogSource, /useSession/);
  assert.match(dialogSource, /enabled: isActive && isAuthenticated/);
});

test("recharge dialog launches credit checkout from package buttons", () => {
  assert.match(dialogSource, /api\.api\.checkout\.\$post/);
  assert.match(dialogSource, /packageId: pkg\.id/);
  assert.match(dialogSource, /window\.location\.assign\(json\.data\.checkoutUrl\)/);
  assert.match(packageCardSource, /common:recharge\.buyNow/);
  assert.doesNotMatch(packageCardSource, /common:actions\.comingSoon/);
});

test("recharge package cards show list price and automatic beta price", () => {
  assert.match(packageCardSource, /pkg\.listPrice/);
  assert.match(packageCardSource, /pkg\.price/);
  assert.match(packageCardSource, /pricingPage\.badges\.earlyBird/);
  assert.match(packageCardSource, /line-through/);
  assert.match(packageCardSource, /pricePerHundredCredits/);
  assert.match(packageCardSource, /packageHelpers\.unitPrice/);
});

test("recharge dialog sends signed-out users to login before checkout", () => {
  assert.match(dialogSource, /if \(!session\)/);
  assert.match(dialogSource, /navigate\(ROUTES\.LOGIN/);
});

test("recharge dialog keeps Stripe trust proof without implying that packs unlock models", () => {
  assert.match(dialogSource, /StripeWordmark/);
  assert.match(dialogSource, /LockKeyIcon/);
  assert.match(dialogSource, /creditScopeLabel/);
  assert.match(dialogSource, /creditScopeText/);
  assert.doesNotMatch(dialogSource, /RECHARGE_MODEL_FAMILIES|RechargeModelMarquee/);
});

test("recharge dialog puts credit packages before the secondary subscription action", () => {
  const recommendationIndex = dialogSource.indexOf("<SubscriptionRecommendation");
  const packagesIndex = dialogSource.indexOf("CREDIT_PACKAGES.map");
  assert.ok(recommendationIndex >= 0 && recommendationIndex > packagesIndex);
  assert.match(dialogSource, /border border-border px-4/);
  assert.match(dialogSource, /recharge\.packagesTitle/);
  assert.doesNotMatch(packageCardSource, /BonusStamp|recommendedTag|text-5xl|text-4xl/);
  assert.match(packageCardSource, /border-border\/60 bg-muted\/20/);
});

test("recharge dialog keeps a restrained desktop shell", () => {
  assert.match(dialogSource, /sm:max-w-4xl/);
  assert.match(dialogSource, /max-w-lg/);
  assert.match(dialogSource, /sm:grid-cols-\[minmax\(0,1fr\)_280px\]/);
  assert.match(dialogSource, /max-w-2xl/);
});

test("recharge dialog stays above canvas-owned panels", () => {
  assert.match(dialogSource, /style=\{\{ zIndex: 600 \}\}/);
});

test("recharge dialog payment method FAQ mentions Alipay language switching", () => {
  assert.match(enCommonSource, /paymentMethodsQ/);
  assert.match(enCommonSource, /Alipay/);
  assert.match(enCommonSource, /Chinese/);
  assert.match(zhCommonSource, /paymentMethodsQ/);
  assert.match(zhCommonSource, /支付宝/);
  assert.match(zhCommonSource, /中文/);
});

test("recharge FAQ keeps models credit-based and limits subscriptions to storage and concurrency", () => {
  assert.match(enCommonSource, /membershipBenefitsQ/);
  assert.match(enCommonSource, /higher storage/);
  assert.match(enCommonSource, /concurrency/);
  assert.match(enCommonSource, /every model is already available with credits/i);
  assert.doesNotMatch(enCommonSource, /member models/i);
  assert.match(zhCommonSource, /membershipBenefitsQ/);
  assert.match(zhCommonSource, /更高存储容量/);
  assert.match(zhCommonSource, /并行任务/);
  assert.match(zhCommonSource, /所有模型本来就能用算力使用/);
  assert.doesNotMatch(zhCommonSource, /会员模型/);
});
