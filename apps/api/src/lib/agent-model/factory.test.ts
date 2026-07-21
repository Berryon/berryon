import Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentModelAdapter } from "./types";

const createAnthropicMessagesAdapterMock = vi.hoisted(() =>
  vi.fn(
    ({
      model,
      provider = "anthropic",
    }: {
      client: Anthropic;
      model: string;
      provider?: string;
    }): AgentModelAdapter => ({
      identity: { provider, protocol: "anthropic-messages", model },
      createSession: vi.fn(),
    }),
  ),
);

vi.mock("./anthropic-adapter", () => ({
  createAnthropicMessagesAdapter: createAnthropicMessagesAdapterMock,
}));

import { createAgentModelAdapter } from "./factory";

const BASE_ENV = {
  ANTHROPIC_API_KEY: "test-key",
  ANTHROPIC_MODEL: "claude-test",
};

describe("createAgentModelAdapter", () => {
  beforeEach(() => {
    createAnthropicMessagesAdapterMock.mockClear();
  });

  it("creates the Anthropic Messages transport with the configured model", () => {
    const adapter = createAgentModelAdapter(BASE_ENV);

    expect(adapter.identity).toEqual({
      provider: "anthropic",
      protocol: "anthropic-messages",
      model: "claude-test",
    });
    expect(createAnthropicMessagesAdapterMock).toHaveBeenCalledOnce();

    const { client, model, provider } = createAnthropicMessagesAdapterMock.mock.calls[0][0];
    expect(client).toBeInstanceOf(Anthropic);
    expect(client.apiKey).toBe("test-key");
    expect(client.baseURL).toBe("https://api.anthropic.com");
    expect(client.timeout).toBe(180_000);
    expect(model).toBe("claude-test");
    expect(provider).toBe("anthropic");
  });

  it.each(["https://api.anthropic.com", "https://api.anthropic.com/v1/"])(
    "recognizes the official Anthropic endpoint %s",
    (baseURL) => {
      const adapter = createAgentModelAdapter({ ...BASE_ENV, ANTHROPIC_BASE_URL: baseURL });

      expect(adapter.identity.provider).toBe("anthropic");
      expect(createAnthropicMessagesAdapterMock.mock.calls[0][0].client.baseURL).toBe(baseURL);
    },
  );

  it("uses an honest generic identity for an Anthropic-compatible endpoint", () => {
    const baseURL = "https://api.minimax.example/anthropic";

    const adapter = createAgentModelAdapter({ ...BASE_ENV, ANTHROPIC_BASE_URL: baseURL });

    expect(adapter.identity).toEqual({
      provider: "anthropic-compatible",
      protocol: "anthropic-messages",
      model: "claude-test",
    });
    expect(createAnthropicMessagesAdapterMock.mock.calls[0][0].client.baseURL).toBe(baseURL);
  });

  it("lets an explicit provider override endpoint inference", () => {
    const adapter = createAgentModelAdapter({
      ...BASE_ENV,
      ANTHROPIC_BASE_URL: "https://proxy.example/v1",
      AGENT_MODEL_PROVIDER: "minimax",
    });

    expect(adapter.identity).toEqual({
      provider: "minimax",
      protocol: "anthropic-messages",
      model: "claude-test",
    });
  });

  it("ignores surrounding whitespace in the explicit provider identity", () => {
    const adapter = createAgentModelAdapter({
      ...BASE_ENV,
      AGENT_MODEL_PROVIDER: "  minimax  ",
    });

    expect(adapter.identity.provider).toBe("minimax");
  });

  it("requires an Anthropic API key for the current protocol transport", () => {
    expect(() =>
      createAgentModelAdapter({ ANTHROPIC_API_KEY: undefined, ANTHROPIC_MODEL: "claude-test" }),
    ).toThrow("[Agent Model] ANTHROPIC_API_KEY is required");
    expect(createAnthropicMessagesAdapterMock).not.toHaveBeenCalled();
  });
});
