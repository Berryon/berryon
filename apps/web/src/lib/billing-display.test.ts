import assert from "node:assert/strict";
import test from "node:test";
import { formatCostLabel } from "./billing-display";

const estimate = (cost: string) => `Est. ${cost}`;

test("billed runs show the list price to a tenth of a cent", () => {
  assert.equal(formatCostLabel(35_000, true, estimate), "$0.035");
  assert.equal(formatCostLabel(1_250_000, true, estimate), "$1.250");
  assert.equal(formatCostLabel(0, true, estimate), "$0.000");
});

test("self-host shows the same price as an estimate", () => {
  assert.equal(formatCostLabel(35_000, false, estimate), "Est. $0.035");
});

test("sub-tenth-cent prices are not rounded down to zero", () => {
  assert.equal(formatCostLabel(400, true, estimate), "<$0.001");
});
