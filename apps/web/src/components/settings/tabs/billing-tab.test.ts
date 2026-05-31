import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const billingTabSource = readFileSync(resolve(import.meta.dirname, "./billing-tab.tsx"), "utf8");

test("billing tab replaces history when redirecting to Stripe portal", () => {
  assert.match(billingTabSource, /window\.location\.replace\(json\.data\.portalUrl\)/);
  assert.doesNotMatch(billingTabSource, /window\.location\.href = json\.data\.portalUrl/);
});

test("billing tab promotes Pro subscription before credit packs", () => {
  assert.match(billingTabSource, /openSubscriptionDialog/);
  assert.match(billingTabSource, /settings:billing\.proUpsellTitle/);
  assert.match(
    billingTabSource,
    /openSubscriptionDialog\(\)[\s\S]*settings:billing\.upgradeToPro[\s\S]*openRecharge\(\)/,
  );
});
