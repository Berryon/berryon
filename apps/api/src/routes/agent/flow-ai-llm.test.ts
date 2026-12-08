import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../../env";
import { resolveFlowLlmTransport } from "./flow-ai-llm";

const KEYS = [
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
  "OPENAI_MODEL",
  "DEEPSEEK_API_KEY",
  "DEEPSEEK_BASE_URL",
  "DEEPSEEK_MODEL",
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_BASE_URL",
  "ANTHROPIC_MODEL",
] as const;

function setEnv(values: Partial<Record<(typeof KEYS)[number], string>>) {
  Object.assign(env, values);
}

describe("resolveFlowLlmTransport", () => {
  const saved = new Map<string, unknown>();

  beforeEach(() => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    for (const key of KEYS) {
      saved.set(key, env[key]);
      (env as Record<string, unknown>)[key] = undefined;
    }
  });

  afterEach(() => {
    for (const key of KEYS) (env as Record<string, unknown>)[key] = saved.get(key);
    vi.unstubAllEnvs();
  });

  it("follows the single provider rule for server keys", () => {
    setEnv({ ANTHROPIC_API_KEY: "sk-ant", ANTHROPIC_MODEL: "claude-test" });
    expect(resolveFlowLlmTransport()).toEqual({
      kind: "anthropic",
      apiKey: "sk-ant",
      baseURL: "https://api.anthropic.com",
      model: "claude-test",
    });

    setEnv({ OPENAI_API_KEY: "sk-openai", OPENAI_MODEL: "gpt-4o" });
    expect(resolveFlowLlmTransport()).toMatchObject({
      kind: "openai",
      apiKey: "sk-openai",
      baseURL: "https://api.openai.com/v1",
      model: "gpt-4o",
    });
  });

  it("lets BYOK keys override the server keys", () => {
    setEnv({ OPENAI_API_KEY: "sk-openai" });
    expect(resolveFlowLlmTransport({ anthropicApiKey: "sk-ant-user" })).toEqual({
      kind: "anthropic",
      apiKey: "sk-ant-user",
      baseURL: "https://api.anthropic.com",
      model: "claude-sonnet-4-6",
    });
    expect(resolveFlowLlmTransport({ openaiApiKey: "sk-user" })).toMatchObject({
      kind: "openai",
      apiKey: "sk-user",
      model: "gpt-4o-mini",
    });
  });

  it("returns null when nothing is configured", () => {
    expect(resolveFlowLlmTransport()).toBeNull();
  });
});
