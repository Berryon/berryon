import { afterEach, describe, expect, it, vi } from "vitest";

describe("agent model environment", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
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
