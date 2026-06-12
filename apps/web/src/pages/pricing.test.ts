import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const pricingSource = readFileSync(resolve(import.meta.dirname, "./pricing.tsx"), "utf8");

test("pricing opens the subscription dialog instead of launching credit checkout directly", () => {
  assert.match(
    pricingSource,
    /import \{ openSubscriptionDialog \} from "@\/stores\/use-subscription-store";/,
  );
  assert.match(pricingSource, /onClick=\{openSubscriptionDialog\}/);
  assert.match(pricingSource, /public:pricingPage\.subscriptionCta/);
  assert.doesNotMatch(pricingSource, /disabled/);
  assert.doesNotMatch(pricingSource, /common:actions\.comingSoon/);
  assert.doesNotMatch(pricingSource, /api\.api\.checkout/);
  assert.doesNotMatch(pricingSource, /window\.location\.replace\(data\.checkoutUrl\)/);
});
