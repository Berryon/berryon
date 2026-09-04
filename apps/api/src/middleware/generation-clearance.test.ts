import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGenerationClearanceExpiry } from "../lib/generation-clearance-service";
import { getSessionOrMock } from "../lib/mock-session";
import { requireGenerationClearance } from "./generation-clearance";

vi.mock("../env", () => ({ env: { TURNSTILE_SECRET_KEY: "secret-key" } }));
vi.mock("../lib/generation-clearance-service", () => ({
  getGenerationClearanceExpiry: vi.fn(),
}));
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: vi.fn() }));

const app = new Hono()
  .use("/generate", requireGenerationClearance("marketing"))
  .post("/generate", (c) => c.json({ success: true }));

describe("requireGenerationClearance", () => {
  beforeEach(() => {
    vi.mocked(getSessionOrMock).mockResolvedValue({
      user: { id: "user-1", email: "user@example.com" },
      session: { id: "session-1" },
    } as Awaited<ReturnType<typeof getSessionOrMock>>);
    vi.mocked(getGenerationClearanceExpiry).mockReset();
  });

  it("blocks generation until the current session has clearance", async () => {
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
  });
});
