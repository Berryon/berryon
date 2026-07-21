import { afterEach, describe, expect, it, vi } from "vitest";

describe("agent model environment", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("preserves an explicit model provider identity", async () => {
    vi.stubEnv("AGENT_MODEL_PROVIDER", "minimax");
    vi.resetModules();

    const { env } = await import("./env");

    expect(env.AGENT_MODEL_PROVIDER).toBe("minimax");
  });
});
