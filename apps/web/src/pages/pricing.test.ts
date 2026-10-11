import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const pricingSource = readFileSync(resolve(import.meta.dirname, "./pricing.tsx"), "utf8");

test("pricing presents subscriptions and credit packs as separate tabbed purchase modes", () => {
  assert.match(pricingSource, /import \{ SubscriptionPricingContent \}/);
  assert.match(pricingSource, /import \{ RechargePricingContent \}/);
  assert.match(
    pricingSource,
    /searchParams.get\("tab"\) === "subscription" \? "subscription" : "credits"/,
  );
  assert.match(pricingSource, /params.set\("tab", value\)/);
  assert.match(pricingSource, /TabsTrigger value="subscription"/);
  assert.match(pricingSource, /TabsTrigger value="credits"/);
  assert.equal(pricingSource.match(/data-\[state=inactive\]:hidden/g)?.length, 2);
  assert.equal(pricingSource.match(/forceMount/g)?.length, 2);
  assert.match(
    pricingSource,
    /<SubscriptionPricingContent onOpenRecharge=\{\(\) => setTab\("credits"\)\} \/>/,
  );
  assert.match(pricingSource, /<RechargePricingContent/);
  assert.match(pricingSource, /onOpenSubscription=\{\(\) => setTab\("subscription"\)\}/);
  assert.doesNotMatch(pricingSource, /openSubscriptionDialog|openRechargeDialog/);
});
