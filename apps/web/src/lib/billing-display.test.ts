import assert from "node:assert/strict";
import test from "node:test";
import { formatApprovalLabel, formatCostLabel } from "./billing-display";

test("billed runs show the balance charge to a tenth of a cent", () => {
  assert.equal(formatCostLabel(35_000, true), "$0.035");
  assert.equal(formatCostLabel(1_250_000, true), "$1.250");
  assert.equal(formatCostLabel(0, true), "$0.000");
});

test("self-host never advertises a provider estimate or a free generation", () => {
  assert.equal(formatCostLabel(0, false), "");
  assert.equal(formatCostLabel(42_000, false), "");
});

test("sub-tenth-cent prices are not rounded down to zero", () => {
  assert.equal(formatCostLabel(400, true), "<$0.001");
});

test("approval amounts distinguish fractional reference seconds without rounding the cap", () => {
  assert.equal(formatApprovalLabel(432000, true), "$0.432");
  assert.equal(formatApprovalLabel(432384, true), "$0.432384");
  assert.equal(formatApprovalLabel(40320, true), "$0.04032");
  assert.equal(formatApprovalLabel(1, true), "$0.000001");
  assert.equal(formatApprovalLabel(432384, false), "");
});
