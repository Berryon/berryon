import assert from "node:assert/strict";
import test from "node:test";
import { readCheckoutConfirmation, trackConfirmedPurchase } from "./checkout-confirmation";

test("payment confirmation rejects HTTP failure and unconfirmed success envelopes", async () => {
  for (const response of [
    Response.json(
      { success: true, data: { confirmed: true, transactionId: "order" } },
      { status: 409 },
    ),
    Response.json({ success: false }),
    Response.json({ success: true, data: { confirmed: false, transactionId: "order" } }),
  ])
    await assert.rejects(readCheckoutConfirmation(response));
  assert.equal(
    (
      await readCheckoutConfirmation(
        Response.json({ success: true, data: { confirmed: true, transactionId: "order" } }),
      )
    ).transactionId,
    "order",
  );
});

test("confirmed purchase is deduplicated by transaction and never guessed from redirect params", () => {
  const oldWindow = globalThis.window;
  const calls: unknown[][] = [];
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: { pathname: "/app" },
      gtag: (...args: unknown[]) => calls.push(args),
      localStorage: {
        getItem: (key: string) => values.get(key),
        setItem: (key: string, value: string) => values.set(key, value),
      },
      sessionStorage: { getItem: () => JSON.stringify({ tool_slug: "ai-logo-generator" }) },
    },
  });
  try {
    const payment = {
      confirmed: true as const,
      transactionId: "order:confirmed",
      kind: "balance" as const,
      amount: 1500,
      currency: "usd",
    };
    assert.equal(trackConfirmedPurchase(payment), true);
    assert.equal(trackConfirmedPurchase(payment), false);
    values.set("berryon:purchase:order:prior-page", "1");
    assert.equal(trackConfirmedPurchase({ ...payment, transactionId: "order:prior-page" }), false);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], [
      "event",
      "purchase",
      {
        tool_slug: "ai-logo-generator",
        transaction_id: "order:confirmed",
        checkout_kind: "balance",
        currency: "USD",
        value: 15,
        page_path: "/app",
      },
    ]);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: oldWindow });
  }
});
