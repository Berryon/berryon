import assert from "node:assert/strict";
import test from "node:test";
import {
  cleanCheckoutReturnSearch,
  getCheckoutReturnSessionId,
  getCheckoutReturnState,
} from "./checkout-return";

test("checkout return state detects successful and cancelled redirects", () => {
  assert.equal(getCheckoutReturnState("?recharge=success&session_id=cs_test"), "success");
  assert.equal(getCheckoutReturnState("?recharge=cancelled"), "cancelled");
  assert.equal(getCheckoutReturnState("?recharge=unknown"), null);
  assert.equal(getCheckoutReturnState("?foo=bar"), null);
});

test("checkout return search cleanup removes legacy and Stripe redirect params", () => {
  assert.equal(
    cleanCheckoutReturnSearch("?recharge=success&session_id=cs_test&tab=billing&foo=bar"),
    "tab=billing&foo=bar",
  );
  assert.equal(cleanCheckoutReturnSearch("?recharge=cancelled&canceled=true"), "");
});

test("checkout return session id reads Stripe redirect session", () => {
  assert.equal(
    getCheckoutReturnSessionId("?subscription=success&session_id=cs_test_123"),
    "cs_test_123",
  );
  assert.equal(getCheckoutReturnSessionId("?subscription=success"), null);
});
