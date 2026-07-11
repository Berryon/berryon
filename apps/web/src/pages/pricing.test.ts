import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const pricingSource = readFileSync(resolve(import.meta.dirname, "./pricing.tsx"), "utf8");

test("pricing presents subscriptions and credit packs as separate tabbed purchase modes", () => {
  assert.match(
    pricingSource,
    /import \{ openSubscriptionDialog \} from "@\/stores\/use-subscription-store";/,
  );
  assert.match(
    pricingSource,
    /import \{ openRechargeDialog \} from "@\/stores\/use-recharge-store";/,
  );
  assert.match(pricingSource, /Tabs defaultValue="subscription"/);
  assert.match(pricingSource, /TabsTrigger value="subscription"/);
  assert.match(pricingSource, /TabsTrigger value="credits"/);
  assert.match(pricingSource, /onClick=\{openSubscriptionDialog\}/);
  assert.match(pricingSource, /onClick=\{\(\) => openRechargeDialog\(\)\}/);
  assert.match(pricingSource, /public:pricingPage\.subscriptionCta/);
  assert.match(pricingSource, /public:pricingPage\.creditSection\.cta/);
  assert.match(pricingSource, /formatPlanPrice\(monthlyPrice, language\)/);
  assert.match(pricingSource, /pkg\.listPrice/);
  assert.match(pricingSource, /pkg\.price/);
  assert.match(pricingSource, /public:pricingPage\.badges\.earlyBird/);
  assert.match(pricingSource, /common:subscription\.planFeatures\.premiumModels/);
  assert.doesNotMatch(pricingSource, /disabled/);
  assert.doesNotMatch(pricingSource, /common:actions\.comingSoon/);
  assert.doesNotMatch(pricingSource, /common:subscription\.features\.premiumModels/);
  assert.doesNotMatch(pricingSource, /formatCurrency\(monthlyPrice/);
  assert.doesNotMatch(pricingSource, /api\.api\.checkout/);
  assert.doesNotMatch(pricingSource, /window\.location\.replace\(data\.checkoutUrl\)/);
});
