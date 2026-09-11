import { afterEach, describe, expect, it, vi } from "vitest";

describe("agent model environment", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("parses and normalizes the optional CSV origin allowlist", async () => {
    vi.stubEnv(
      "ALLOWED_ORIGINS",
      " https://BERRYON.art:443/, https://berryon.ai,https://berryon.art ",
    );
    vi.resetModules();
    const { env } = await import("./env");
    expect(env.ALLOWED_ORIGINS).toEqual(["https://berryon.art", "https://berryon.ai"]);
  });

  it("leaves the allowlist absent for backwards compatibility", async () => {
    vi.stubEnv("ALLOWED_ORIGINS", undefined);
    vi.resetModules();
    expect((await import("./env")).env.ALLOWED_ORIGINS).toBeUndefined();
  });

  it.each(["production", "development"] as const)(
    "only allows removing BETTER_AUTH_URL in production allowlist mode (%s)",
    async (mode) => {
      vi.stubEnv("NODE_ENV", mode);
      vi.stubEnv("PORTLESS_URL", undefined);
      vi.stubEnv("BETTER_AUTH_URL", undefined);
      vi.stubEnv("ALLOWED_ORIGINS", "https://berryon.art,https://berryon.ai");
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.resetModules();
      if (mode === "production")
        expect((await import("./env")).env.BETTER_AUTH_URL).toBeUndefined();
      else await expect(import("./env")).rejects.toThrow("Invalid environment variables");
    },
  );

  it("rejects missing BETTER_AUTH_URL without production ALLOWED_ORIGINS", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PORTLESS_URL", undefined);
    vi.stubEnv("BETTER_AUTH_URL", undefined);
    vi.stubEnv("ALLOWED_ORIGINS", undefined);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.resetModules();
    await expect(import("./env")).rejects.toThrow("Invalid environment variables");
  });

  it.each([
    "",
    " ",
    ",",
    "https://berryon.art,",
    "berryon.art",
    "*",
    "https://*.berryon.art",
    "https://berryon.art/path",
    "https://berryon.art/?",
    "https://berryon.art/#",
    "https://user:pass@berryon.art",
    "ftp://berryon.art",
    "null",
    "https://berryon.art/../",
    "https://berryon.\nart",
  ])("rejects invalid ALLOWED_ORIGINS at startup: %j", async (value) => {
    vi.stubEnv("ALLOWED_ORIGINS", value);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.resetModules();
    await expect(import("./env")).rejects.toThrow("Invalid environment variables");
  });

  it("keeps absent boolean flags false after parsing defaults", async () => {
    vi.stubEnv("DEV_MOCK_SESSION", undefined);
    vi.stubEnv("BETA_MODE", undefined);
    vi.resetModules();
    const { env } = await import("./env");
    expect(env.DEV_MOCK_SESSION).toBe(false);
    expect(env.BETA_MODE).toBe(false);
  });

  it("preserves an explicit model provider identity", async () => {
    vi.stubEnv("AGENT_MODEL_PROVIDER", "minimax");
    vi.resetModules();

    const { env } = await import("./env");

    expect(env.AGENT_MODEL_PROVIDER).toBe("minimax");
  });

  it("accepts the OpenAI Responses transport for the Agent", async () => {
    vi.stubEnv("AGENT_MODEL_PROTOCOL", "openai-responses");
    vi.stubEnv("DEEPSEEK_API_KEY", "test-deepseek-key");
    vi.resetModules();

    const { env } = await import("./env");

    expect(env.AGENT_MODEL_PROTOCOL).toBe("openai-responses");
    expect(env.DEEPSEEK_API_KEY).toBe("test-deepseek-key");
  });

  it("keeps the Agent V2 DeepSeek protocol independent from the legacy runtime", async () => {
    vi.stubEnv("AGENT_MODEL_PROTOCOL", "anthropic-messages");
    vi.stubEnv("AGENT_V2_DEEPSEEK_PROTOCOL", "openai-chat-completions");
    vi.resetModules();

    const { env } = await import("./env");

    expect(env.AGENT_MODEL_PROTOCOL).toBe("anthropic-messages");
    expect(env.AGENT_V2_DEEPSEEK_PROTOCOL).toBe("openai-chat-completions");
  });
});
