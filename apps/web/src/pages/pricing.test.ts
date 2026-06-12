import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const pricingSource = readFileSync(resolve(import.meta.dirname, "./pricing.tsx"), "utf8");

test("pricing keeps subscription plan entrypoints disabled while plans are paused", () => {
  assert.doesNotMatch(pricingSource, /openSubscriptionDialog/);
  assert.doesNotMatch(pricingSource, /use-subscription-store/);
  assert.match(pricingSource, /public:pricingPage\.subscriptionCta/);
  assert.match(pricingSource, /disabled/);
  assert.doesNotMatch(pricingSource, /common:actions\.comingSoon/);
  assert.doesNotMatch(pricingSource, /api\.api\.checkout/);
  assert.doesNotMatch(pricingSource, /window\.location\.replace\(data\.checkoutUrl\)/);
});
