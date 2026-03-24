import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import checkoutRoute from "./checkout";

describe("checkout route", () => {
  it("rejects new subscription checkout requests because billing is pay-as-you-go only", async () => {
    const app = new Hono();
    app.route("/checkout", checkoutRoute);

    const res = await app.request("/checkout/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier: "pro", interval: "month" }),
    });

    expect(res.status).toBe(410);

    const json: any = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("SUBSCRIPTION_DISABLED");
  });
});
