import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { rewardEvents } from "../db/schema";
import { hashRewardIdentifier, SIGNUP_REWARD_EVENT_COOKIE } from "../lib/reward-event-service";
import { verifyTurnstileToken } from "../lib/turnstile-service";
import { createTestUser } from "../test/setup";
import signupRewardsRoute from "./signup-rewards";

vi.mock("../lib/turnstile-service", () => ({
  verifyTurnstileToken: vi.fn(),
}));

const mockedVerifyTurnstileToken = vi.mocked(verifyTurnstileToken);

function createTestApp() {
  return new Hono().route("/api/signup-rewards", signupRewardsRoute);
}

async function getRewardEvents() {
  return db.select().from(rewardEvents);
}

describe("signup rewards route", () => {
  beforeEach(() => {
    mockedVerifyTurnstileToken.mockReset();
  });

  it("creates a pending signup bonus reward event for valid Turnstile", async () => {
    mockedVerifyTurnstileToken.mockResolvedValue({
      enabled: true,
      success: true,
      action: "signup",
      hostname: "berryon.art",
      challengeTs: "2026-04-29T00:00:00Z",
    });

    const res = await createTestApp().request("/api/signup-rewards/prepare", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": "203.0.113.10",
      },
      body: JSON.stringify({ turnstileToken: "valid-token" }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      success: true,
      data: { prepared: true, turnstileVerified: true },
    });

    const events = await getRewardEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "signup_bonus",
      status: "pending",
      amount: 0,
      ipHash: hashRewardIdentifier("203.0.113.10"),
      turnstileAction: "signup",
      turnstileHostname: "berryon.art",
    });
  });

  it("sets an HTTP-only signup reward event cookie", async () => {
    mockedVerifyTurnstileToken.mockResolvedValue({
      enabled: true,
      success: true,
    });

    const res = await createTestApp().request("/api/signup-rewards/prepare", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ turnstileToken: "valid-token" }),
    });

    const [event] = await getRewardEvents();
    const setCookie = res.headers.get("set-cookie");

    expect(setCookie).toContain(`${SIGNUP_REWARD_EVENT_COOKIE}=${event.id}`);
    expect(setCookie).toContain("HttpOnly");
  });

  it("hashes provided email without storing plaintext", async () => {
    mockedVerifyTurnstileToken.mockResolvedValue({
      enabled: true,
      success: true,
    });

    await createTestApp().request("/api/signup-rewards/prepare", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "Creator@Gmail.com",
        turnstileToken: "valid-token",
      }),
    });

    const events = await getRewardEvents();
    expect(events).toHaveLength(1);
    expect(events[0].emailHash).toBe(hashRewardIdentifier("creator@gmail.com"));
    expect(events[0].emailHash).not.toBe("Creator@Gmail.com");
  });

  it("hashes Gmail aliases to the same reward identity", async () => {
    mockedVerifyTurnstileToken.mockResolvedValue({
      enabled: true,
      success: true,
    });

    for (const email of ["John.Smith+berry@gmail.com", "j.o.h.n.s.m.i.t.h+second@googlemail.com"]) {
      await createTestApp().request("/api/signup-rewards/prepare", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, turnstileToken: "valid-token" }),
      });
    }

    const events = await getRewardEvents();
    expect(events).toHaveLength(2);
    expect(new Set(events.map((event) => event.emailHash))).toEqual(
      new Set([hashRewardIdentifier("johnsmith@gmail.com")]),
    );
  });

  it("rejects untrusted domains before a new account can register", async () => {
    mockedVerifyTurnstileToken.mockResolvedValue({
      enabled: true,
      success: true,
    });

    const response = await createTestApp().request("/api/signup-rewards/prepare", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "creator@unknown-company.example",
        turnstileToken: "valid-token",
      }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "EMAIL_DOMAIN_NOT_ALLOWED" },
    });
    await expect(getRewardEvents()).resolves.toHaveLength(0);
    expect(mockedVerifyTurnstileToken).not.toHaveBeenCalled();
  });

  it("keeps existing accounts on legacy domains able to sign in", async () => {
    mockedVerifyTurnstileToken.mockResolvedValue({ enabled: true, success: true });
    await createTestUser({ email: "existing@legacy-company.example" });

    const response = await createTestApp().request("/api/signup-rewards/prepare", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "existing@legacy-company.example",
        turnstileToken: "valid-token",
      }),
    });

    expect(response.status).toBe(200);
    await expect(getRewardEvents()).resolves.toHaveLength(1);
  });

  it.each(["invalid-token", ""])(
    "keeps signup available with invalid or missing Turnstile (%s)",
    async (turnstileToken) => {
      mockedVerifyTurnstileToken.mockResolvedValue({
        enabled: true,
        success: false,
        errorCodes: ["invalid-input-response"],
      });

      const res = await createTestApp().request("/api/signup-rewards/prepare", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(turnstileToken ? { turnstileToken } : {}),
      });

      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({
        success: true,
        data: { prepared: true, turnstileVerified: false },
      });
      const [event] = await getRewardEvents();
      expect(event.metadata).toMatchObject({ turnstile: { success: false } });
    },
  );

  it("keeps signup available when Siteverify is unavailable", async () => {
    mockedVerifyTurnstileToken.mockResolvedValue({
      enabled: true,
      success: false,
      errorCodes: ["internal-error"],
    });

    const res = await createTestApp().request("/api/signup-rewards/prepare", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ turnstileToken: "token" }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      success: true,
      data: { prepared: true, turnstileVerified: false },
    });
    const [event] = await getRewardEvents();
    expect(event.metadata).toMatchObject({
      turnstile: { success: false, errorCodes: ["internal-error"] },
    });
  });

  it("does not report verified when Turnstile is disabled", async () => {
    mockedVerifyTurnstileToken.mockResolvedValue({ enabled: false, success: true });

    const res = await createTestApp().request("/api/signup-rewards/prepare", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ turnstileToken: "token" }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      success: true,
      data: { prepared: true, turnstileVerified: false },
    });
  });

  it("passes the client IP and signup action to Turnstile verification", async () => {
    mockedVerifyTurnstileToken.mockResolvedValue({
      enabled: true,
      success: true,
    });

    await createTestApp().request("/api/signup-rewards/prepare", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "198.51.100.12, 198.51.100.1",
      },
      body: JSON.stringify({ turnstileToken: "valid-token" }),
    });

    expect(mockedVerifyTurnstileToken).toHaveBeenCalledWith({
      token: "valid-token",
      remoteIp: "198.51.100.12",
      expectedAction: "signup",
    });
  });
});
