import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import { formatStudioUsd } from "./studio-models";

test("a Studio price is never below the charge and at most one step above it", () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 100_000_000 }), (microUsd) => {
      const shown = Math.round(Number(formatStudioUsd(microUsd)?.slice(1)) * 1_000_000);
      assert.ok(shown >= microUsd);
      assert.ok(shown - microUsd < (microUsd >= 100_000 ? 10_000 : 1_000));
    }),
    { seed: 20261229 },
  );
});
