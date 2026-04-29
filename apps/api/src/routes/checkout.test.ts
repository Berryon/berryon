import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import checkoutRoute, { buildCheckoutSuccessUrl } from "./checkout";

describe("checkout route", () => {
  it("builds checkout success urls for home and safe return paths", () => {
    expect(buildCheckoutSuccessUrl("https://berryon.art/")).toBe(
      "https://berryon.art/home?recharge=success&session_id={CHECKOUT_SESSION_ID}",
    );
    expect(buildCheckoutSuccessUrl("https://berryon.art", "/canvas/project-1")).toBe(
      "https://berryon.art/canvas/project-1?recharge=success&session_id={CHECKOUT_SESSION_ID}",
    );
    expect(buildCheckoutSuccessUrl("https://berryon.art", "/canvas/project-1?from=billing")).toBe(
      "https://berryon.art/canvas/project-1?from=billing&recharge=success&session_id={CHECKOUT_SESSION_ID}",
    );
  });

  it("falls back to home for unsafe return paths", () => {
    expect(buildCheckoutSuccessUrl("https://berryon.art", "//evil.test")).toBe(
      "https://berryon.art/home?recharge=success&session_id={CHECKOUT_SESSION_ID}",
    );
    expect(buildCheckoutSuccessUrl("https://berryon.art", "/\\evil:test")).toBe(
      "https://berryon.art/home?recharge=success&session_id={CHECKOUT_SESSION_ID}",
    );
  });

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
