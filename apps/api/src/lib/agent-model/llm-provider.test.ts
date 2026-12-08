import { describe, expect, it } from "vitest";
import { type LlmProviderEnv, resolveLlmProvider } from "./llm-provider";

const CLOUD = { selfHost: false };
const SELF_HOST = { selfHost: true };

const DEEPSEEK_ENV: LlmProviderEnv = {
  DEEPSEEK_API_KEY: "ds-key",
  DEEPSEEK_BASE_URL: "https://api.deepseek.com",
  DEEPSEEK_MODEL: "deepseek-flash",
};
const OPENAI_ENV: LlmProviderEnv = {
  OPENAI_API_KEY: "sk-openai",
  OPENAI_BASE_URL: "https://openrouter.ai/api/v1",
  OPENAI_MODEL: "openai/gpt-4o",
};
const ANTHROPIC_ENV: LlmProviderEnv = {
  ANTHROPIC_API_KEY: "sk-ant",
  ANTHROPIC_BASE_URL: "https://api.minimaxi.example/anthropic",
  ANTHROPIC_MODEL: "MiniMax-M3",
};

describe("resolveLlmProvider", () => {
  it("Cloud with only DEEPSEEK_API_KEY uses DeepSeek over the OpenAI protocol", () => {
    expect(resolveLlmProvider(DEEPSEEK_ENV, undefined, CLOUD)).toEqual({
      vendor: "deepseek",
      protocol: "openai",
      source: "env",
      apiKey: "ds-key",
      baseURL: "https://api.deepseek.com",
      model: "deepseek-flash",
    });
  });

  it("Cloud keeps DeepSeek when other keys are present and never routes to Anthropic", () => {
    const env = { ...DEEPSEEK_ENV, ...OPENAI_ENV, ...ANTHROPIC_ENV };
    expect(resolveLlmProvider(env, undefined, CLOUD)?.vendor).toBe("deepseek");
    expect(resolveLlmProvider(ANTHROPIC_ENV, undefined, CLOUD)).toBeNull();
  });

  it("self-host with only OPENAI_API_KEY uses the OpenAI-compatible endpoint", () => {
    expect(resolveLlmProvider(OPENAI_ENV, undefined, SELF_HOST)).toEqual({
      vendor: "openai",
      protocol: "openai",
      source: "env",
      apiKey: "sk-openai",
      baseURL: "https://openrouter.ai/api/v1",
      model: "openai/gpt-4o",
    });
  });

  it("self-host with only ANTHROPIC_API_KEY uses the Anthropic-compatible endpoint", () => {
    expect(resolveLlmProvider(ANTHROPIC_ENV, undefined, SELF_HOST)).toEqual({
      vendor: "anthropic",
      protocol: "anthropic",
      source: "env",
      apiKey: "sk-ant",
      baseURL: "https://api.minimaxi.example/anthropic",
      model: "MiniMax-M3",
    });
  });

  it("self-host prefers OPENAI_API_KEY over DEEPSEEK_API_KEY, then Anthropic last", () => {
    expect(
      resolveLlmProvider({ ...DEEPSEEK_ENV, ...OPENAI_ENV }, undefined, SELF_HOST)?.vendor,
    ).toBe("openai");
    expect(
      resolveLlmProvider({ ...DEEPSEEK_ENV, ...ANTHROPIC_ENV }, undefined, SELF_HOST)?.vendor,
    ).toBe("deepseek");
  });

  it("Cloud falls back to OPENAI_API_KEY only when DeepSeek is not configured", () => {
    expect(resolveLlmProvider(OPENAI_ENV, undefined, CLOUD)?.vendor).toBe("openai");
  });

  it("treats blank keys as unset", () => {
    expect(
      resolveLlmProvider({ DEEPSEEK_API_KEY: " ", OPENAI_API_KEY: "", ANTHROPIC_API_KEY: "\n" }),
    ).toBeNull();
  });

  describe("BYOK overrides", () => {
    const allEnv = { ...DEEPSEEK_ENV, ...OPENAI_ENV, ...ANTHROPIC_ENV };

    it("a BYOK OpenAI-compatible key beats every env key and keeps the user's endpoint", () => {
      expect(
        resolveLlmProvider(
          allEnv,
          { openaiApiKey: " sk-user ", openaiBaseUrl: "https://llm.example/v1" },
          SELF_HOST,
        ),
      ).toEqual({
        vendor: "openai",
        protocol: "openai",
        source: "byok",
        apiKey: "sk-user",
        baseURL: "https://llm.example/v1",
        model: undefined,
      });
    });

    it("a BYOK Anthropic-compatible key beats env keys, with official defaults", () => {
      expect(resolveLlmProvider(allEnv, { anthropicApiKey: "sk-ant-user" }, SELF_HOST)).toEqual({
        vendor: "anthropic",
        protocol: "anthropic",
        source: "byok",
        apiKey: "sk-ant-user",
        baseURL: "https://api.anthropic.com",
        model: "claude-sonnet-4-6",
      });
    });

    it("a BYOK DeepSeek key is OpenAI-compatible and never inherits the server's model", () => {
      expect(resolveLlmProvider(allEnv, { deepseekApiKey: "ds-user" }, SELF_HOST)).toEqual({
        vendor: "deepseek",
        protocol: "openai",
        source: "byok",
        apiKey: "ds-user",
        baseURL: "https://api.deepseek.com",
        model: "deepseek-chat",
      });
    });

    it("prefers BYOK OpenAI over BYOK DeepSeek over BYOK Anthropic", () => {
      const byok = { openaiApiKey: "a", deepseekApiKey: "b", anthropicApiKey: "c" };
      expect(resolveLlmProvider({}, byok, SELF_HOST)?.vendor).toBe("openai");
      expect(resolveLlmProvider({}, { ...byok, openaiApiKey: "" }, SELF_HOST)?.vendor).toBe(
        "deepseek",
      );
      expect(
        resolveLlmProvider({}, { anthropicApiKey: "c", openaiApiKey: " " }, SELF_HOST)?.vendor,
      ).toBe("anthropic");
    });

    it("falls through to env when BYOK holds no key", () => {
      expect(
        resolveLlmProvider(OPENAI_ENV, { openaiBaseUrl: "https://llm.example/v1" }, SELF_HOST),
      ).toMatchObject({ source: "env", baseURL: "https://openrouter.ai/api/v1" });
    });
  });
});
