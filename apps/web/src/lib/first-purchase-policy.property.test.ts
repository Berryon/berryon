import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import { shouldPromptFirstPurchase } from "./first-purchase-policy";

const profileArbitrary = fc.record(
  {
    hasPurchased: fc.boolean(),
    billingEnabled: fc.boolean(),
    balanceMicroUsd: fc.integer({ min: -1_000_000, max: 100_000_000 }),
  },
  { requiredKeys: [] },
);

test("the first purchase dialog never interrupts a user who still has balance", () => {
  fc.assert(
    fc.property(profileArbitrary, fc.integer({ min: 1, max: 100_000_000 }), (profile, balance) => {
      assert.equal(shouldPromptFirstPurchase({ ...profile, balanceMicroUsd: balance }), false);
    }),
    { seed: 20261227 },
  );
});

test("the dialog opens only for a billed, never-purchased user known to have no balance", () => {
  fc.assert(
    fc.property(profileArbitrary, (profile) => {
      const expected =
        profile.billingEnabled !== false &&
        profile.hasPurchased === false &&
        profile.balanceMicroUsd !== undefined &&
        profile.balanceMicroUsd <= 0;
      assert.equal(shouldPromptFirstPurchase(profile), expected);
    }),
    { seed: 20261227 },
  );
});
