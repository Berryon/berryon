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
  assert.match(billingTabSource, /const planTier = userData\?\.plan\?\.tier \?\? "free"/);
  assert.match(billingTabSource, /const hasSubscriptionBillingAccount = planTier !== "free"/);
  assert.match(
    billingTabSource,
    /const canOpenBillingPortal = hasOrders \|\| hasSubscriptionBillingAccount/,
  );
  assert.match(billingTabSource, /\{canOpenBillingPortal \? \(/);
});

test("billing tab makes subscription primary and credit top-up secondary", () => {
  assert.match(billingTabSource, /useSubscriptionStore/);
  assert.match(billingTabSource, /onClick=\{\(\) => openSubscription\(\)\}/);
  assert.match(billingTabSource, /variant="link"/);
  assert.match(billingTabSource, /onClick=\{\(\) => openRecharge\(\)\}/);
  assert.match(billingTabSource, /text-blue-400/);
  assert.match(billingTabSource, /underline-offset-4/);
  assert.match(billingTabSource, /settings:billing\.buyCredits/);
  assert.match(billingTabSource, /settings:billing\.upgradeToPro/);
  assert.doesNotMatch(billingTabSource, /<Plus/);
  assert.match(zhSettingsSource, /upgradeToPro: "去订阅"/);
  assert.match(enSettingsSource, /upgradeToPro: "Subscribe"/);

  const subscriptionActionIndex = billingTabSource.indexOf("onClick={() => openSubscription()}");
  const rechargeActionIndex = billingTabSource.indexOf("onClick={() => openRecharge()}");
  assert.ok(subscriptionActionIndex >= 0 && subscriptionActionIndex < rechargeActionIndex);

  assert.match(billingTabSource, /settings:billing\.subscriptionTitle/);
  assert.match(billingTabSource, /subscriptionBalance/);
  assert.match(billingTabSource, /subscriptionNextRefreshAt/);
  assert.match(billingTabSource, /settings:billing\.nextRefreshOn/);
  assert.match(billingTabSource, /subscriptionStatusLabel/);
  assert.match(billingTabSource, /settings:billing\.subscriptionStatuses/);
  assert.doesNotMatch(billingTabSource, /settings:billing\.proUpsellTitle/);
});

test("billing tab identifies Free as a plan instead of pay as you go", () => {
  assert.match(billingTabSource, /common:subscription\.plans\.\$\{planTier\}\.name/);
  assert.match(billingTabSource, /const currentPlanLabel = t\("settings:billing\.activePlan"/);
  assert.doesNotMatch(
    billingTabSource,
    /const currentPlanLabel[\s\S]{0,180}settings:billing\.payAsYouGo/,
  );
});
