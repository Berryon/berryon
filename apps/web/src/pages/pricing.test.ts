import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const pricingSource = readFileSync(resolve(import.meta.dirname, "./pricing.tsx"), "utf8");

test("pricing login redirect preserves the selected return page", () => {
  assert.match(pricingSource, /useLocation\(\)/);
  assert.match(pricingSource, /navigate\(ROUTES\.LOGIN, \{ state: \{ from: location \} \}\)/);
});

test("pricing replaces history when redirecting to Stripe checkout", () => {
  assert.match(pricingSource, /window\.location\.replace\(data\.checkoutUrl\)/);
  assert.doesNotMatch(pricingSource, /window\.location\.href = data\.checkoutUrl/);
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
