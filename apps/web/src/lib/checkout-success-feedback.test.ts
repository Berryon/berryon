import assert from "node:assert/strict";
import test from "node:test";
import { showCheckoutSuccessToast } from "./checkout-success-feedback";

test("checkout success toast is scheduled after mount effects have run", () => {
  const notifications: string[] = [];
  let scheduledHandler: (() => void) | undefined;

  showCheckoutSuccessToast("Payment succeeded", {
    notify: (message) => notifications.push(message),
    setTimeout: (handler, delay) => {
      assert.equal(delay, 0);
      scheduledHandler = handler;
      return 7;
    },
  });

  assert.deepEqual(notifications, []);
  assert.ok(scheduledHandler);

  scheduledHandler();

  assert.deepEqual(notifications, ["Payment succeeded"]);
});
