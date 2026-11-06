import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const pricingSource = readFileSync(resolve(import.meta.dirname, "./pricing.tsx"), "utf8");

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
