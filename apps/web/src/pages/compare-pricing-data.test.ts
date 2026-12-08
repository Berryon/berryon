import assert from "node:assert/strict";
import test from "node:test";
import { BERRYON_TOPUP_FEE_RATE, SUPPLIER_TRANSPARENCY_CATALOG } from "@repo/shared";
import { formatUnitUsd, getComparePricingGroups } from "./compare-pricing-data";

test("every catalog row becomes one group with Berryon at list price plus the top-up fee", () => {
  const groups = getComparePricingGroups("en");
  assert.equal(groups.length, SUPPLIER_TRANSPARENCY_CATALOG.length);
  for (const row of SUPPLIER_TRANSPARENCY_CATALOG) {
    const group = groups.find((candidate) => candidate.id === row.id);
    assert.ok(group, row.id);
    const berryon = group.rows.find((price) => price.provider === "berryon");
    const units = row.category === "video" ? (row.durationSeconds ?? Number.NaN) : 1;
    assert.ok(berryon);
    assert.ok(
      Math.abs(berryon.unitUsd - (row.supplierListUsd * (1 + BERRYON_TOPUP_FEE_RATE)) / units) <
        1e-12,
    );
    assert.equal(
      group.unit,
      row.category === "video" ? "second" : row.imagesPerRun ? "grid" : "image",
    );
  }
});

test("rows are ordered by price and bars scale to the most expensive row", () => {
  for (const group of getComparePricingGroups("en")) {
    const prices = group.rows.map((row) => row.unitUsd);
    assert.deepEqual(
      prices,
      [...prices].sort((a, b) => a - b),
    );
    assert.equal(group.rows.at(-1)?.widthPct, 100);
  }
});

test("competitor rows appear only where the catalog has a published rate", () => {
  for (const row of SUPPLIER_TRANSPARENCY_CATALOG) {
    const group = getComparePricingGroups("en").find((candidate) => candidate.id === row.id);
    const providers = new Set(group?.rows.map((price) => price.provider));
    assert.equal(providers.has("lovart"), row.lovartStandardUsd !== null);
    assert.equal(providers.has("renoise"), row.renoiseStandardUsd !== null);
  }
});

test("formatUnitUsd keeps three decimals under a dollar", () => {
  assert.equal(formatUnitUsd(0.026375), "$0.026");
  assert.equal(formatUnitUsd(0.2279), "$0.228");
  assert.equal(formatUnitUsd(1.234), "$1.23");
});
