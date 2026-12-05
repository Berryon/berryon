import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../env";
import { getGenerationClearanceExpiry } from "../lib/generation-clearance-service";
import { getSessionOrMock } from "../lib/mock-session";
import { requireGenerationClearance } from "./generation-clearance";

vi.mock("../env", () => ({ env: { TURNSTILE_SECRET_KEY: "secret-key", NODE_ENV: "production" } }));
vi.mock("../lib/generation-clearance-service", () => ({
  getGenerationClearanceExpiry: vi.fn(),
}));
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: vi.fn() }));

describe("requireGenerationClearance", () => {
  beforeEach(() => {
    env.NODE_ENV = "production";
    env.TURNSTILE_SECRET_KEY = "secret-key";
    vi.mocked(getSessionOrMock).mockResolvedValue({
      user: { id: "user-1", email: "user@example.com" },
      session: { id: "session-1" },
    } as Awaited<ReturnType<typeof getSessionOrMock>>);
    vi.mocked(getGenerationClearanceExpiry).mockReset();
  });

  it.each([
    ["development", undefined, "admin@example.com", 200],
    ["development", "secret-key", "admin@example.com", 403],
    ["production", undefined, "admin@example.com", 403],
    ["production", "secret-key", "admin@example.com", 403],
    ["production", "secret-key", "user@example.com", 403],
    ["production", undefined, "user@example.com", 403],
    ["development", "secret-key", "user@example.com", 403],
    ["development", undefined, "user@example.com", 200],
  ] as const)(
    "app enforces clearance for every account with %s configuration",
    async (nodeEnv, secret, email, status) => {
      env.NODE_ENV = nodeEnv;
      env.TURNSTILE_SECRET_KEY = secret;
      vi.mocked(getSessionOrMock).mockResolvedValue({
        user: { id: "user-1", email },
        session: { id: "session-1" },
      } as Awaited<ReturnType<typeof getSessionOrMock>>);
      vi.mocked(getGenerationClearanceExpiry).mockResolvedValue(null);
      const app = new Hono()
        .use("/generate", requireGenerationClearance("app"))
        .post("/generate", (c) => c.json({ success: true }));
      expect((await app.request("/generate", { method: "POST" })).status).toBe(status);
      expect(getGenerationClearanceExpiry).toHaveBeenCalledTimes(status === 403 ? 1 : 0);
    },
  );

  it.each(["app", "marketing"] as const)(
    "%s fails closed in production without a Turnstile key",
    async (scope) => {
      env.TURNSTILE_SECRET_KEY = undefined;
      vi.mocked(getGenerationClearanceExpiry).mockResolvedValue(null);
      const app = new Hono()
        .use("/generate", requireGenerationClearance(scope))
        .post("/generate", (c) => c.json({ success: true }));
      expect((await app.request("/generate", { method: "POST" })).status).toBe(403);
    },
  );

  it.each(["app", "marketing"] as const)(
    "%s blocks generation until the current session has clearance",
    async (scope) => {
      const app = new Hono()
        .use("/generate", requireGenerationClearance(scope))
        .post("/generate", (c) => c.json({ success: true }));
      vi.mocked(getGenerationClearanceExpiry).mockResolvedValueOnce(null);
      const denied = await app.request("/generate", { method: "POST" });

      expect(denied.status).toBe(403);
      expect(await denied.json()).toMatchObject({
        error: { code: "GENERATION_CLEARANCE_REQUIRED" },
      });

      vi.mocked(getGenerationClearanceExpiry).mockResolvedValueOnce(new Date());
      const allowed = await app.request("/generate", { method: "POST" });

      expect(allowed.status).toBe(200);
      expect(getGenerationClearanceExpiry).toHaveBeenLastCalledWith({
        userId: "user-1",
        sessionId: "session-1",
      });
    },
  );
});
