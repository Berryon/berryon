import assert from "node:assert/strict";
import test from "node:test";
import { formatCostLabel } from "./billing-display";

test("billed runs show the balance charge to a tenth of a cent", () => {
  assert.equal(formatCostLabel(35_000, true), "$0.035");
  assert.equal(formatCostLabel(1_250_000, true), "$1.250");
  assert.equal(formatCostLabel(0, true), "$0.000");
});

test("self-host never advertises a provider estimate or a free generation", () => {
  assert.equal(formatCostLabel(0, false), "");
  assert.equal(formatCostLabel(42_000, false), "");
});

test("fractional prices round up to three decimals", () => {
  assert.equal(formatCostLabel(400, true), "$0.001");
  assert.equal(formatCostLabel(432_384, true), "$0.433");
  assert.equal(formatCostLabel(40_320, true), "$0.041");
});
