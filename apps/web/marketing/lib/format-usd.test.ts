import assert from "node:assert/strict";
import test from "node:test";
import { formatQuoteUsd, MARKETING_BILLING } from "./format-usd";

test("formatQuoteUsd shows list prices exactly, with at least two decimals", () => {
  assert.equal(formatQuoteUsd(15_000), "$0.015");
  assert.equal(formatQuoteUsd(17_500), "$0.0175");
  assert.equal(formatQuoteUsd(57_144), "$0.057144");
  assert.equal(formatQuoteUsd(1_147_500), "$1.1475");
  assert.equal(formatQuoteUsd(80_000), "$0.08");
  assert.equal(formatQuoteUsd(2_000_000), "$2.00");
  assert.equal(formatQuoteUsd(1_000_000), "$1.00");
  assert.equal(formatQuoteUsd(1), "$0.000001");
});

test("MARKETING_BILLING matches the checkout constants", () => {
  assert.equal(MARKETING_BILLING.signupBalance, "$1.00");
  assert.equal(MARKETING_BILLING.minTopUp, "$10");
  assert.equal(MARKETING_BILLING.maxTopUp, "$5,000");
  assert.equal(MARKETING_BILLING.topUpFee, "5.5% + $0.40");
});
