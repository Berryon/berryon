import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { REFERRAL_ATTRIBUTION_COOKIE } from "../lib/referral-attribution";
import { setReferralCode } from "../lib/referral-service";
import { createTestUser } from "../test";
import referralRoute from "./referral";

function createTestApp() {
  return new Hono().route("/api/referral", referralRoute);
}

describe("referral route", () => {
  it("captures a valid referral code in an HTTP-only auth-scoped cookie", async () => {
    const referrer = await createTestUser();
    const code = await setReferralCode(referrer.id);

    const res = await createTestApp().request("/api/referral/capture", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: code.toLowerCase() }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      success: true,
      data: { captured: true },
    });

    const setCookie = res.headers.get("set-cookie");
    expect(setCookie).toContain(`${REFERRAL_ATTRIBUTION_COOKIE}=${code}`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Path=/api/auth");
  });

  it("rejects invalid referral codes without setting a cookie", async () => {
    const res = await createTestApp().request("/api/referral/capture", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: "NOPE1234" }),
    });

    expect(res.status).toBe(400);
    expect(res.headers.get("set-cookie")).toBeNull();
  });
});
