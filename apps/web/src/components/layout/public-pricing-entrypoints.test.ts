import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const headerSource = readFileSync(resolve(import.meta.dirname, "./public-header.tsx"), "utf8");
const footerSource = readFileSync(resolve(import.meta.dirname, "./public-footer.tsx"), "utf8");
const enPublicSource = readFileSync(
  resolve(import.meta.dirname, "../../locales/en/public.ts"),
  "utf8",
);
const zhPublicSource = readFileSync(
  resolve(import.meta.dirname, "../../locales/zh-CN/public.ts"),
  "utf8",
);

test("public pricing entrypoints stay disabled while membership plans are paused", () => {
  for (const source of [headerSource, footerSource]) {
    assert.doesNotMatch(source, /openSubscriptionDialog/);
    assert.match(source, /disabled/);
    assert.match(source, /public:header\.membershipComingSoon/);
    assert.doesNotMatch(source, /MARKETING_PRICING_URL/);
    assert.doesNotMatch(source, /https:\/\/berryon\.art\/pricing/);
  }

  assert.match(enPublicSource, /membershipComingSoon: "Plans coming soon"/);
  assert.match(zhPublicSource, /membershipComingSoon: "会员敬请期待"/);
});
