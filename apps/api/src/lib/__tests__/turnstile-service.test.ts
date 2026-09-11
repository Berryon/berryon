import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const originalEnv = { ...process.env };

async function importService() {
  vi.resetModules();
  return import("../turnstile-service");
}

function restoreEnv(): void {
  process.env = { ...originalEnv, NODE_ENV: "test" };
  process.env.TURNSTILE_SECRET_KEY = undefined;
  process.env.TURNSTILE_EXPECTED_HOSTNAME = undefined;
  delete process.env.ALLOWED_ORIGINS;
}

function siteverifyResponse(body: object, ok = true) {
  return {
    ok,
    json: vi.fn().mockResolvedValue(body),
  };
}

describe("verifyTurnstileToken", () => {
  it.each([
    ["berryon.art", true],
    ["berryon.ai", true],
    ["BERRYON.AI", true],
    ["legacy.example", false],
    ["marketing.example", false],
    ["override.example", false],
    ["berryon.ai.attacker.example", false],
  ])("checks %s against explicit origins (allowed: %s)", async (hostname, success) => {
    process.env.ALLOWED_ORIGINS = "https://berryon.art, https://berryon.ai";
    process.env.FRONTEND_URL = "https://legacy.example";
    process.env.MARKETING_URL = "https://marketing.example";
    process.env.TURNSTILE_EXPECTED_HOSTNAME = "override.example";
    process.env.TURNSTILE_SECRET_KEY = "secret-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(siteverifyResponse({ success: true, hostname })),
    );
    const { verifyTurnstileToken } = await importService();
    const result = await verifyTurnstileToken({ token: "token" });
    expect(result.success).toBe(success);
    if (!success) expect(result.reason).toBe("hostname_mismatch");
  });

  beforeEach(() => {
    restoreEnv();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    restoreEnv();
    vi.unstubAllGlobals();
  });

  it("skips Siteverify when no secret is configured", async () => {
    process.env.NODE_ENV = "production";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { verifyTurnstileToken } = await importService();

    await expect(verifyTurnstileToken({ token: "" })).resolves.toEqual({
      enabled: false,
      success: true,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails closed for a forced production flow without a secret", async () => {
    process.env.NODE_ENV = "production";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { verifyTurnstileToken } = await importService();

    await expect(verifyTurnstileToken({ token: "token", forceEnabled: true })).resolves.toEqual({
      enabled: true,
      success: false,
      reason: "not_configured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns success with enabled false when no secret is configured outside production", async () => {
    const { verifyTurnstileToken } = await importService();

    const result = await verifyTurnstileToken({ token: "token" });

    expect(result).toEqual({
      enabled: false,
      success: true,
    });
  });

  it("uses the frontend URL as the production hostname when the optional override is missing", async () => {
    process.env.NODE_ENV = "production";
    process.env.TURNSTILE_SECRET_KEY = "secret-key";
    process.env.FRONTEND_URL = "https://app.berryon.art";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        siteverifyResponse({
          success: true,
          hostname: "app.berryon.art",
          action: "signup",
        }),
      ),
    );
    const { verifyTurnstileToken } = await importService();

    await expect(
      verifyTurnstileToken({ token: "token", expectedAction: "signup" }),
    ).resolves.toEqual({
      enabled: true,
      success: true,
      hostname: "app.berryon.art",
      action: "signup",
    });
  });

  it("posts secret, response, and remoteip to Siteverify on success", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret-key";
    const fetchMock = vi.fn().mockResolvedValue(
      siteverifyResponse({
        success: true,
        hostname: "berryon.art",
        action: "signup",
        challenge_ts: "2026-04-29T10:00:00.000Z",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { verifyTurnstileToken } = await importService();

    const result = await verifyTurnstileToken({
      token: "token",
      remoteIp: "203.0.113.10",
      expectedAction: "signup",
    });

    expect(result).toEqual({
      enabled: true,
      success: true,
      hostname: "berryon.art",
      action: "signup",
      challengeTs: "2026-04-29T10:00:00.000Z",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      expect.objectContaining({
        method: "POST",
        body: expect.any(FormData),
      }),
    );
    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect(body.get("secret")).toBe("secret-key");
    expect(body.get("response")).toBe("token");
    expect(body.get("remoteip")).toBe("203.0.113.10");
    expect(body.get("idempotency_key")).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it("returns success false without throwing when Siteverify fails validation", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret-key";
    const fetchMock = vi.fn().mockResolvedValue(
      siteverifyResponse({
        success: false,
        "error-codes": ["invalid-input-response"],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { verifyTurnstileToken } = await importService();

    await expect(verifyTurnstileToken({ token: "bad-token" })).resolves.toEqual({
      enabled: true,
      success: false,
      errorCodes: ["invalid-input-response"],
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries a non-2xx response once", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret-key";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(siteverifyResponse({}, false))
      .mockResolvedValueOnce(siteverifyResponse({ success: true, hostname: "berryon.art" }));
    vi.stubGlobal("fetch", fetchMock);
    const { verifyTurnstileToken } = await importService();

    await expect(verifyTurnstileToken({ token: "token" })).resolves.toMatchObject({
      enabled: true,
      success: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries invalid Siteverify JSON once", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret-key";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockRejectedValue(new SyntaxError("Invalid JSON")),
      })
      .mockResolvedValueOnce(siteverifyResponse({ success: true, hostname: "berryon.art" }));
    vi.stubGlobal("fetch", fetchMock);
    const { verifyTurnstileToken } = await importService();

    await expect(verifyTurnstileToken({ token: "token" })).resolves.toMatchObject({
      enabled: true,
      success: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries a Siteverify internal error once", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret-key";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        siteverifyResponse({ success: false, "error-codes": ["internal-error"] }),
      )
      .mockResolvedValueOnce(siteverifyResponse({ success: true, hostname: "berryon.art" }));
    vi.stubGlobal("fetch", fetchMock);
    const { verifyTurnstileToken } = await importService();

    await expect(verifyTurnstileToken({ token: "token" })).resolves.toMatchObject({
      enabled: true,
      success: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fails closed after two transport failures with one idempotency key", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret-key";
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("network unavailable"));
    vi.stubGlobal("fetch", fetchMock);
    const { verifyTurnstileToken } = await importService();

    await expect(verifyTurnstileToken({ token: "token" })).resolves.toEqual({
      enabled: true,
      success: false,
      errorCodes: ["internal-error"],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const firstBody = fetchMock.mock.calls[0][1].body as FormData;
    const secondBody = fetchMock.mock.calls[1][1].body as FormData;
    expect(secondBody.get("idempotency_key")).toBe(firstBody.get("idempotency_key"));
  });

  it("returns success false when the hostname does not match the expected hostname", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret-key";
    process.env.TURNSTILE_EXPECTED_HOSTNAME = "berryon.art";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        siteverifyResponse({
          success: true,
          hostname: "evil.example",
        }),
      ),
    );
    const { verifyTurnstileToken } = await importService();

    const result = await verifyTurnstileToken({ token: "token" });

    expect(result).toEqual({
      enabled: true,
      success: false,
      reason: "hostname_mismatch",
      hostname: "evil.example",
    });
  });

  it("accepts the configured app and marketing hostnames", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret-key";
    process.env.TURNSTILE_EXPECTED_HOSTNAME = "berryon.art";
    process.env.FRONTEND_URL = "https://app.berryon.art";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(siteverifyResponse({ success: true, hostname: "app.berryon.art" })),
    );
    const { verifyTurnstileToken } = await importService();

    await expect(verifyTurnstileToken({ token: "token" })).resolves.toMatchObject({
      success: true,
      hostname: "app.berryon.art",
    });
  });

  it("returns success false when the action does not match the expected action", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        siteverifyResponse({
          success: true,
          hostname: "berryon.art",
          action: "login",
        }),
      ),
    );
    const { verifyTurnstileToken } = await importService();

    const result = await verifyTurnstileToken({
      token: "token",
      expectedAction: "signup",
    });

    expect(result).toEqual({
      enabled: true,
      success: false,
      reason: "action_mismatch",
      action: "login",
    });
  });
});
