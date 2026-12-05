import assert from "node:assert/strict";
import test from "node:test";
import { createCheckoutSchema, createSubscriptionCheckoutSchema } from "@repo/shared";
import {
  cleanCheckoutReturnSearch,
  getCheckoutReturnPath,
  getCheckoutReturnSessionId,
  getCheckoutReturnState,
} from "./checkout-return";

test("checkout return path preserves a valid pathname, search, and hash", () => {
  const returnPath = getCheckoutReturnPath({
    pathname: "/canvas/project-1",
    search: "?utm_source=newsletter",
    hash: "#shape-2",
  });

  assert.equal(returnPath, "/canvas/project-1?utm_source=newsletter#shape-2");
  assert.equal(
    createCheckoutSchema.safeParse({ packageId: "credits-100", returnPath }).success,
    true,
  );
  assert.equal(
    createSubscriptionCheckoutSchema.safeParse({
      tier: "pro",
      interval: "monthly",
      returnPath,
    }).success,
    true,
  );

  const maxLengthPath = getCheckoutReturnPath({
    pathname: "/canvas",
    search: `?${"x".repeat(192)}`,
    hash: "",
  });
  assert.equal(maxLengthPath?.length, 200);
});

test("checkout return path falls back to pathname when query or hash is too long", () => {
  const pathname = "/canvas/project-1";
  const longQueryResult = getCheckoutReturnPath({
    pathname,
    search: `?${"x".repeat(183)}`,
    hash: "",
  });
  const longHashResult = getCheckoutReturnPath({
    pathname,
    search: "",
    hash: `#${"x".repeat(200)}`,
  });

  assert.equal(longQueryResult, pathname);
  assert.equal(`${pathname}?${"x".repeat(183)}`.length, 201);
  assert.equal(longHashResult, pathname);

  for (const returnPath of [longQueryResult, longHashResult]) {
    assert.equal(
      createCheckoutSchema.safeParse({ packageId: "credits-100", returnPath }).success,
      true,
    );
    assert.equal(
      createSubscriptionCheckoutSchema.safeParse({
        tier: "pro",
        interval: "monthly",
        returnPath,
      }).success,
      true,
    );
  }
});

test("checkout return path omits invalid or oversized pathnames", () => {
  assert.equal(
    getCheckoutReturnPath({ pathname: "canvas", search: "?from=home", hash: "" }),
    undefined,
  );
  assert.equal(
    getCheckoutReturnPath({ pathname: `/${"x".repeat(200)}`, search: "", hash: "" }),
    undefined,
  );
  assert.equal(createCheckoutSchema.safeParse({ packageId: "credits-100" }).success, true);
  assert.equal(
    createSubscriptionCheckoutSchema.safeParse({ tier: "pro", interval: "monthly" }).success,
    true,
  );
});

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
