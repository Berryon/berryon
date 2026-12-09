import assert from "node:assert/strict";
import test from "node:test";
import { formatCostLabel } from "./billing-display";

const estimate = (cost: string) => `Est. ${cost}`;

test("billed runs show the balance charge to a tenth of a cent", () => {
  assert.equal(formatCostLabel(35_000, true, estimate), "$0.035");
  assert.equal(formatCostLabel(1_250_000, true, estimate), "$1.250");
  assert.equal(formatCostLabel(0, true, estimate), "$0.000");
});

test("self-host estimates the supplier price, without the Cloud usage margin", () => {
  // A $0.035 supplier price is charged as $0.042 on Cloud.
  assert.equal(formatCostLabel(42_000, false, estimate), "Est. $0.035");
});

test("sub-tenth-cent prices are not rounded down to zero", () => {
  assert.equal(formatCostLabel(400, true, estimate), "<$0.001");
});
