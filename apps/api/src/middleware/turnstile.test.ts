import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { verifyTurnstileToken } from "../lib/turnstile-service";
import { requireTurnstile } from "./turnstile";

vi.mock("../lib/turnstile-service", () => ({
  verifyTurnstileToken: vi.fn(),
}));

const app = new Hono()
  .use("/generate", requireTurnstile("generation"))
  .post("/generate", (c) => c.json({ success: true }));

beforeEach(() => {
  vi.mocked(verifyTurnstileToken).mockReset();
});

describe("requireTurnstile", () => {
  it("validates the request token before reaching a protected generation route", async () => {
    vi.mocked(verifyTurnstileToken).mockResolvedValueOnce({ enabled: true, success: false });
    const denied = await app.request("/generate", {
      method: "POST",
      headers: {
        "cf-connecting-ip": "203.0.113.42",
        "cf-turnstile-response": "invalid-token",
      },
    });

    expect(denied.status).toBe(400);
    expect(verifyTurnstileToken).toHaveBeenCalledWith({
      token: "invalid-token",
      remoteIp: "203.0.113.42",
      expectedAction: "generation",
      forceEnabled: undefined,
    });

    vi.mocked(verifyTurnstileToken).mockResolvedValueOnce({ enabled: true, success: true });
    const allowed = await app.request("/generate", {
      method: "POST",
      headers: { "cf-turnstile-response": "valid-token" },
    });

    expect(allowed.status).toBe(200);
  });

  it("returns service unavailable when Siteverify exhausts its retry budget", async () => {
    vi.mocked(verifyTurnstileToken).mockResolvedValueOnce({
      enabled: true,
      success: false,
      errorCodes: ["internal-error"],
    });

    const response = await app.request("/generate", { method: "POST" });

    expect(response.status).toBe(503);
  });
});
