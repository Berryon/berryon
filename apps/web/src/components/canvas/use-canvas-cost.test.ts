import assert from "node:assert/strict";
import test from "node:test";
import { createCanvasCost } from "./use-canvas-cost";

test("self-hosted tools never evaluate a Cloud tariff or format a charge", () => {
  const unavailable = (): never => assert.fail("unexpected pricing call");
  assert.deepEqual(createCanvasCost(false, unavailable)(unavailable), {
    approvedMicroUsd: undefined,
    cost: undefined,
  });
});

test("the submitted ceiling and label use a single quote, including a zero quote", () => {
  const cost = createCanvasCost(true, (value) => `microUSD ${value}`);
  let calls = 0;
  assert.deepEqual(
    cost(() => ++calls * 74000),
    {
      approvedMicroUsd: 74000,
      cost: "microUSD 74000",
    },
  );
  assert.equal(calls, 1);
  assert.deepEqual(
    cost(() => 0),
    { approvedMicroUsd: 0, cost: "microUSD 0" },
  );
});
