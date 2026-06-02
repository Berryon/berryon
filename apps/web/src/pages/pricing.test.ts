import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const pricingSource = readFileSync(resolve(import.meta.dirname, "./pricing.tsx"), "utf8");

test("pricing keeps credit package checkout disabled while payments are pending launch", () => {
  assert.match(pricingSource, /disabled/);
  assert.match(pricingSource, /common:actions\.comingSoon/);
  assert.doesNotMatch(pricingSource, /api\.api\.checkout/);
  assert.doesNotMatch(pricingSource, /window\.location\.replace\(data\.checkoutUrl\)/);
});

test("pricing hides the inactive subscription comparison modal entrypoint", () => {
  assert.doesNotMatch(
    pricingSource,
    /import \{ openSubscriptionDialog \} from "@\/stores\/use-subscription-store";/,
  );
  assert.doesNotMatch(pricingSource, /public:pricingPage\.subscriptionCta/);
  assert.doesNotMatch(pricingSource, /public:pricingPage\.subscriptionSecondaryCta/);
  assert.doesNotMatch(pricingSource, /openSubscriptionDialog/);
});
