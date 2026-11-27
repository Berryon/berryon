import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const pricingSource = readFileSync(resolve(import.meta.dirname, "./pricing.tsx"), "utf8");
const enPublicSource = readFileSync(
  resolve(import.meta.dirname, "../locales/en/public.ts"),
  "utf8",
);
const zhPublicSource = readFileSync(
  resolve(import.meta.dirname, "../locales/zh-CN/public.ts"),
  "utf8",
);

test("pricing renders both purchase paths on one marketing page", () => {
  assert.match(
    pricingSource,
    /import \{ useCreditCheckout \} from "@\/hooks\/use-credit-checkout"/,
  );
  assert.match(
    pricingSource,
    /import \{ useSubscriptionCheckout \} from "@\/hooks\/use-subscription-checkout"/,
  );
  assert.match(pricingSource, /id="credit-packs"/);
  assert.match(pricingSource, /id="subscription-plans"/);
  assert.match(pricingSource, /function CreditPacksSection/);
  assert.match(pricingSource, /function PlansSection/);
  assert.doesNotMatch(pricingSource, /SubscriptionPricingContent|RechargePricingContent/);
  assert.doesNotMatch(pricingSource, /forceMount|TabsTrigger|data-\[state=inactive\]:hidden/);
  assert.doesNotMatch(pricingSource, /openSubscriptionDialog|openRechargeDialog/);
});

test("pricing keeps checkout pricing data-driven and the tab query as a scroll anchor", () => {
  assert.match(pricingSource, /BERRYON_SUBSCRIPTION_PLANS/);
  assert.match(pricingSource, /CREDIT_PACKAGES/);
  assert.match(pricingSource, /getSubscriptionMonthlyPriceUsd/);
  assert.match(pricingSource, /getSubscriptionAnnualBillingSavingsUsd/);
  assert.match(pricingSource, /SIGNUP_BONUS_CREDITS/);
  assert.match(pricingSource, /export function resolvePricingTab/);
  assert.match(pricingSource, /get\("tab"\) === "subscription" \? "subscription" : "credits"/);
  assert.match(pricingSource, /params\.set\("tab", next\)/);
});

test("subscription plan cards label the early-bird discount like credit packs", () => {
  assert.match(pricingSource, /getSubscriptionListMonthlyPriceUsd/);
  assert.match(pricingSource, /BERRYON_EARLY_BIRD_DISCOUNT_PERCENT/);
  assert.match(pricingSource, /pricingPage\.badges\.earlyBird/);
});

test("pricing copy presents models as credit-based rather than plan-gated", () => {
  assert.doesNotMatch(
    enPublicSource,
    /Premium model access|every model your plan unlocks|member models/i,
  );
  assert.doesNotMatch(zhPublicSource, /高级模型权限|套餐解锁的所有模型|会员模型/);
  assert.match(enPublicSource, /All models, paid with credits/);
  assert.match(zhPublicSource, /全部模型 · 按算力使用/);
});
