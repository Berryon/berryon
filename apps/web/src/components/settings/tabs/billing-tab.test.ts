import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const billingTabSource = readFileSync(resolve(import.meta.dirname, "./billing-tab.tsx"), "utf8");

test("billing tab replaces history when redirecting to Stripe portal", () => {
  assert.match(billingTabSource, /window\.location\.replace\(json\.data\.portalUrl\)/);
  assert.doesNotMatch(billingTabSource, /window\.location\.href = json\.data\.portalUrl/);
});

test("billing tab uses subscription upgrade for free users and recharge for active members", () => {
  assert.match(billingTabSource, /useSubscriptionStore/);
  assert.match(billingTabSource, /openRecharge\(\)/);
  assert.match(billingTabSource, /openSubscription\(\)/);
  assert.match(billingTabSource, /settings:billing\.buyCredits/);
  assert.match(billingTabSource, /settings:billing\.upgradeToPro/);
  assert.match(billingTabSource, /settings:billing\.subscriptionTitle/);
  assert.match(billingTabSource, /subscriptionBalance/);
  assert.doesNotMatch(billingTabSource, /settings:billing\.proUpsellTitle/);
});
