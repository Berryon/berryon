import assert from "node:assert/strict";
import test from "node:test";
import { accountCopy } from "./account";
import { componentCopy } from "./components";

test("all marketing locales describe starter credits and share the current balance contract", () => {
  const keys = Object.keys(accountCopy.en).sort();
  for (const locale of ["en", "zh-CN", "ja", "ko"] as const) {
    const copy = accountCopy[locale];
    assert.deepEqual(Object.keys(copy).sort(), keys);
    assert.ok(copy.buyCredits.length > 0);
    assert.equal("daily" in copy, false);
    assert.equal("dailyNote" in copy, false);
    assert.match(componentCopy[locale].marketingToolRunner.auth.body, /100/);
    assert.doesNotMatch(componentCopy[locale].marketingToolRunner.auth.body, /200/);
  }
});
