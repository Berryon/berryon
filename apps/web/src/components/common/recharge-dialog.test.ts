import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const dialogSource = readFileSync(resolve(import.meta.dirname, "./recharge-dialog.tsx"), "utf8");
const packageCardSource = readFileSync(
  resolve(import.meta.dirname, "./recharge-package-card.tsx"),
  "utf8",
);
const enCommonSource = readFileSync(
  resolve(import.meta.dirname, "../../locales/en/common.ts"),
  "utf8",
);
const zhCommonSource = readFileSync(
  resolve(import.meta.dirname, "../../locales/zh-CN/common.ts"),
  "utf8",
);

test("recharge dialog places payment methods first in FAQ", () => {
  assert.match(dialogSource, /const FAQ_KEYS = \[\s*"paymentMethods",/);
});

test("recharge dialog does not fetch private user data while signed out", () => {
  assert.match(dialogSource, /useSession/);
  assert.match(dialogSource, /enabled: isOpen && isAuthenticated/);
});

test("recharge dialog launches credit checkout from package buttons", () => {
  assert.match(dialogSource, /api\.api\.checkout\.\$post/);
  assert.match(dialogSource, /packageId: pkg\.id/);
  assert.match(dialogSource, /window\.location\.assign\(json\.data\.checkoutUrl\)/);
  assert.match(packageCardSource, /common:recharge\.buyNow/);
  assert.doesNotMatch(packageCardSource, /common:actions\.comingSoon/);
});

test("recharge package cards show list price and automatic beta price", () => {
  assert.match(packageCardSource, /pkg\.listPrice/);
  assert.match(packageCardSource, /pkg\.price/);
  assert.match(packageCardSource, /pricingPage\.badges\.earlyBird/);
  assert.match(packageCardSource, /line-through/);
});

test("recharge dialog sends signed-out users to login before checkout", () => {
  assert.match(dialogSource, /if \(!session\)/);
  assert.match(dialogSource, /navigate\(ROUTES\.LOGIN/);
});

test("recharge dialog includes model lineup and Stripe trust proof", () => {
  assert.match(dialogSource, /RECHARGE_MODEL_FAMILIES/);
  assert.match(dialogSource, /RechargeModelMarquee/);
  assert.match(dialogSource, /StripeWordmark/);
  assert.match(dialogSource, /LockKeyIcon/);
});

test("recharge dialog trust strip shows model families instead of providers", () => {
  assert.match(dialogSource, /getModelDisplayName\("gpt-image-2"\)/);
  for (const modelName of [
    "Nano Banana 2",
    "FLUX 2 Pro",
    "SeedDream 5 Lite",
    "Kling 3.0 Pro",
    "SeedDance 1.5 Pro",
    "Seedance 2.0",
  ]) {
    assert.match(dialogSource, new RegExp(modelName));
  }

  assert.doesNotMatch(dialogSource, /@lobehub\/icons/);
  assert.doesNotMatch(dialogSource, /provider:/);
  assert.doesNotMatch(dialogSource, /apimart/i);
  assert.doesNotMatch(dialogSource, /"fal"/);
  assert.doesNotMatch(dialogSource, /name: "Fal"/);
  assert.doesNotMatch(dialogSource, /name: "Google"/);
});

test("recharge dialog model marquee does not duplicate model family names", () => {
  assert.doesNotMatch(dialogSource, /RECHARGE_MODEL_FAMILIES\.flatMap/);
  assert.doesNotMatch(dialogSource, /marqueeKey: `\$\{model\.id\}-first`/);
  assert.doesNotMatch(dialogSource, /marqueeKey: `\$\{model\.id\}-second`/);
});

test("recharge dialog model marquee auto-pans without overlay gradients", () => {
  assert.match(dialogSource, /requestAnimationFrame/);
  assert.match(dialogSource, /scrollLeft/);
  assert.match(dialogSource, /maskImage/);
  assert.doesNotMatch(dialogSource, /absolute inset-y-0 left-0/);
  assert.doesNotMatch(dialogSource, /absolute inset-y-0 right-0/);
});

test("recharge dialog widens the shell without over-expanding text sections", () => {
  assert.match(dialogSource, /sm:max-w-4xl/);
  assert.match(dialogSource, /lg:max-w-5xl/);
  assert.match(dialogSource, /max-w-md/);
  assert.match(dialogSource, /sm:grid-cols-\[minmax\(0,1fr\)_280px\]/);
  assert.match(dialogSource, /max-w-2xl/);
});

test("recharge dialog stays above canvas-owned panels", () => {
  assert.match(dialogSource, /style=\{\{ zIndex: 600 \}\}/);
});

test("recharge dialog payment method FAQ mentions Alipay language switching", () => {
  assert.match(enCommonSource, /paymentMethodsQ/);
  assert.match(enCommonSource, /Alipay/);
  assert.match(enCommonSource, /Chinese/);
  assert.match(zhCommonSource, /paymentMethodsQ/);
  assert.match(zhCommonSource, /支付宝/);
  assert.match(zhCommonSource, /中文/);
});
