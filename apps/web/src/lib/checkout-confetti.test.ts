import assert from "node:assert/strict";
import test from "node:test";
import { runCheckoutConfettiFireworks } from "./checkout-confetti";

test("checkout confetti fires from both sides and clears when the duration ends", () => {
  let now = 1_000;
  let intervalHandler: (() => void) | undefined;
  let clearedId: number | undefined;
  const calls: Array<{ particleCount?: number; origin?: { x?: number; y?: number } }> = [];

  runCheckoutConfettiFireworks(
    (options) => {
      calls.push(options);
    },
    {
      now: () => now,
      random: () => 0.5,
      setInterval: (handler, delay) => {
        assert.equal(delay, 250);
        intervalHandler = handler;
        return 42;
      },
      clearInterval: (id) => {
        clearedId = id;
      },
    },
  );

  assert.ok(intervalHandler);
  intervalHandler();

  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.particleCount, 50);
  assert.deepEqual(calls[0]?.origin, { x: 0.2, y: 0.3 });
  assert.equal(calls[1]?.particleCount, 50);
  assert.deepEqual(calls[1]?.origin, { x: 0.8, y: 0.3 });

  now = 6_001;
  intervalHandler();

  assert.equal(clearedId, 42);
});
