import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const dialogSource = readFileSync(resolve(import.meta.dirname, "./recharge-dialog.tsx"), "utf8");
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

test("recharge dialog does not fetch private user or checkout data while signed out", () => {
  assert.match(dialogSource, /useSession/);
  assert.match(dialogSource, /enabled: isOpen && isAuthenticated/);
  assert.match(dialogSource, /if \(!isAuthenticated\) \{/);
  assert.match(dialogSource, /navigate\(ROUTES\.LOGIN, \{ state: \{ from: location \} \}\)/);
});

test("recharge dialog replaces history when redirecting to Stripe checkout", () => {
  assert.match(dialogSource, /window\.location\.replace\(data\.checkoutUrl\)/);
  assert.doesNotMatch(dialogSource, /window\.location\.href = data\.checkoutUrl/);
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

test("recharge dialog payment method FAQ mentions Alipay language switching", () => {
  assert.match(enCommonSource, /paymentMethodsQ/);
  assert.match(enCommonSource, /Alipay/);
  assert.match(enCommonSource, /Chinese/);
  assert.match(zhCommonSource, /paymentMethodsQ/);
  assert.match(zhCommonSource, /支付宝/);
  assert.match(zhCommonSource, /中文/);
});
