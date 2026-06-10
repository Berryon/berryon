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

test("public pricing entrypoints open upgrade plans inside the app", () => {
  for (const source of [headerSource, footerSource]) {
    assert.match(source, /openSubscriptionDialog/);
    assert.match(source, /public:header\.pricing/);
    assert.doesNotMatch(source, /MARKETING_PRICING_URL/);
    assert.doesNotMatch(source, /https:\/\/berryon\.art\/pricing/);
  }

  assert.match(enPublicSource, /pricing: "Upgrade plan"/);
  assert.match(zhPublicSource, /pricing: "升级计划"/);
});
