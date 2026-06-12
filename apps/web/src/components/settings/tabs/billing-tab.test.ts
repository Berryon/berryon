import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const billingTabSource = readFileSync(resolve(import.meta.dirname, "./billing-tab.tsx"), "utf8");

test("billing tab replaces history when redirecting to Stripe portal", () => {
  assert.match(billingTabSource, /window\.location\.replace\(json\.data\.portalUrl\)/);
  assert.doesNotMatch(billingTabSource, /window\.location\.href = json\.data\.portalUrl/);
});

test("billing tab exposes Stripe portal for subscription billing accounts", () => {
  assert.match(billingTabSource, /const planTier = userData\?\.plan\?\.tier \?\? "free"/);
  assert.match(billingTabSource, /const hasSubscriptionBillingAccount = planTier !== "free"/);
  assert.match(
    billingTabSource,
    /const canOpenBillingPortal = hasOrders \|\| hasSubscriptionBillingAccount/,
  );
  assert.match(billingTabSource, /\{canOpenBillingPortal \? \(/);
});

test("billing tab disables subscription upgrades while preserving active member top-ups", () => {
  assert.doesNotMatch(billingTabSource, /useSubscriptionStore/);
  assert.match(billingTabSource, /openRecharge\(\)/);
  assert.doesNotMatch(billingTabSource, /openSubscription\(\)/);
  assert.match(billingTabSource, /disabled=\{!hasActivePlan\}/);
  assert.match(billingTabSource, /settings:billing\.buyCredits/);
  assert.match(billingTabSource, /settings:billing\.membershipComingSoon/);
  assert.match(billingTabSource, /settings:billing\.subscriptionTitle/);
  assert.match(billingTabSource, /subscriptionBalance/);
  assert.match(billingTabSource, /subscriptionNextRefreshAt/);
  assert.match(billingTabSource, /settings:billing\.nextRefreshOn/);
  assert.match(billingTabSource, /subscriptionStatusLabel/);
  assert.match(billingTabSource, /settings:billing\.subscriptionStatuses/);
  assert.doesNotMatch(billingTabSource, /settings:billing\.proUpsellTitle/);
});
