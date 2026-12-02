import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const billingTabSource = readFileSync(resolve(import.meta.dirname, "./billing-tab.tsx"), "utf8");
const zhSettingsSource = readFileSync(
  resolve(import.meta.dirname, "../../../locales/zh-CN/settings.ts"),
  "utf8",
);
const enSettingsSource = readFileSync(
  resolve(import.meta.dirname, "../../../locales/en/settings.ts"),
  "utf8",
);

test("billing tab replaces history when redirecting to Stripe portal", () => {
  assert.match(billingTabSource, /window\.location\.replace\(json\.data\.portalUrl\)/);
  assert.doesNotMatch(billingTabSource, /window\.location\.href = json\.data\.portalUrl/);
});

test("billing tab exposes Stripe portal for subscription billing accounts", () => {
  assert.match(billingTabSource, /const planTier = userData\?\.plan\?\.tier;/);
  assert.match(
    billingTabSource,
    /const hasSubscriptionBillingAccount = planTier != null && planTier !== "free"/,
  );
  assert.match(
    billingTabSource,
    /const canOpenBillingPortal = hasOrders \|\| hasSubscriptionBillingAccount/,
  );
  assert.match(billingTabSource, /\{canOpenBillingPortal \? \(/);
});

test("billing tab offers credit purchases first for confirmed free accounts", () => {
  assert.match(billingTabSource, /const isFreePlan = userData\?\.plan\?\.effectiveTier === "free"/);
  assert.match(billingTabSource, /disabled=\{planState !== "ready"\}/);
  assert.match(billingTabSource, /isFreePlan \? openRecharge\(\) : openSubscription\(\)/);
  assert.match(
    billingTabSource,
    /isFreePlan \? "settings:billing.buyCredits" : "settings:billing.viewPlans"/,
  );
  assert.match(billingTabSource, /isFreePlan \? openSubscription\(\) : openRecharge\(\)/);
  assert.match(zhSettingsSource, /viewPlans: "查看订阅方案"/);
  assert.match(enSettingsSource, /viewPlans: "View subscription plans"/);
});

test("billing tab trusts the complete API balance and no longer advertises daily grants", () => {
  assert.match(billingTabSource, /const totalAvailable = userData\?\.credits/);
  assert.doesNotMatch(
    billingTabSource,
    /dailyBalance|dailyGrantAmount|resetCountdown|billing\.daily/,
  );
  assert.match(billingTabSource, /settings:billing\.subscriptionTitle/);
  assert.match(billingTabSource, /settings:billing\.nextRefreshOn/);
  assert.doesNotMatch(enSettingsSource, /dailyTitle:|resetsIn:|previewDaily:/);
  assert.doesNotMatch(zhSettingsSource, /dailyTitle:|resetsIn:|previewDaily:/);
});

test("billing tab identifies Free as a plan instead of pay as you go", () => {
  assert.match(billingTabSource, /common:subscription\.plans\.\$\{planTier\}\.name/);
  assert.match(billingTabSource, /const currentPlanLabel = t\("settings:billing\.activePlan"/);
  assert.doesNotMatch(
    billingTabSource,
    /const currentPlanLabel[\s\S]{0,180}settings:billing\.payAsYouGo/,
  );
});
