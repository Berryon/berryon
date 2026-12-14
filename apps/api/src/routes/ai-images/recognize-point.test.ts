import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../../env";

const adapterMocks = vi.hoisted(() => ({
  byok: vi.fn(),
  blocked: vi.fn(),
  createOpenAIResponsesAdapter: vi.fn(),
  createAnthropicMessagesAdapter: vi.fn(),
}));

vi.mock("../../lib/agent-run-billing", () => ({ isAgentRunBalanceBlocked: adapterMocks.blocked }));
vi.mock("../../lib/byok-store", () => ({ getByokOverridesForUser: adapterMocks.byok }));
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn().mockResolvedValue({ user: { id: "user-1" }, session: { id: "s-1" } }),
  isMockSessionEnabled: vi.fn().mockReturnValue(false),
}));
vi.mock("../../lib/media-resource-access", () => ({
  assertMediaResourceAccess: vi.fn().mockResolvedValue(undefined),
  mediaResourceKey: vi.fn().mockReturnValue("images/photo.png"),
}));
vi.mock("../../lib/r2", () => ({ readR2Bytes: vi.fn().mockResolvedValue(new Uint8Array([1])) }));
vi.mock("../agent/pin-locator", () => ({
  renderPinLocatorViews: vi.fn().mockResolvedValue({
    locatorDataUrl: "data:image/png;base64,AA==",
    details: [],
  }),
}));
vi.mock("../../lib/agent-model/openai-responses-adapter", () => ({
  createOpenAIResponsesAdapter: adapterMocks.createOpenAIResponsesAdapter,
}));
vi.mock("../../lib/agent-model/anthropic-adapter", () => ({
  createAnthropicMessagesAdapter: adapterMocks.createAnthropicMessagesAdapter,
}));

import recognizePointRoute from "./recognize-point";

function fakeAdapter(provider: string, protocol: string) {
  return {
    identity: { provider, protocol, model: "m" },
    createSession: () => ({
      streamTurn: () => ({
        async *[Symbol.asyncIterator]() {},
        final: async () => ({
          toolCalls: [
            {
              name: "report_detected_objects",
              toolCallId: "t1",
              input: { primaryLabel: "mug", candidates: [{ label: "mug" }] },
            },
          ],
        }),
      }),
    }),
  };
}

const KEYS = [
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
  "OPENAI_MODEL",
  "DEEPSEEK_API_KEY",
  "ANTHROPIC_API_KEY",
] as const;

describe("POST /recognize-point provider selection", () => {
  const saved = new Map<string, unknown>();
  const app = new Hono().route("/", recognizePointRoute);
  const post = () =>
    app.request("/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ imageUrl: "https://media.example.com/photo.png", x: 0.5, y: 0.5 }),
    });

  beforeEach(() => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    for (const key of KEYS) {
      saved.set(key, env[key]);
      (env as Record<string, unknown>)[key] = undefined;
    }
    adapterMocks.createOpenAIResponsesAdapter.mockReset();
    adapterMocks.createAnthropicMessagesAdapter.mockReset();
    adapterMocks.createOpenAIResponsesAdapter.mockReturnValue(
      fakeAdapter("openai", "openai-responses"),
    );
    adapterMocks.createAnthropicMessagesAdapter.mockReturnValue(
      fakeAdapter("anthropic", "anthropic-messages"),
    );
  });

  afterEach(() => {
    for (const key of KEYS) (env as Record<string, unknown>)[key] = saved.get(key);
    vi.unstubAllEnvs();
  });

  it("returns the manual fallback before vision for a drained cloud balance", async () => {
    vi.stubEnv("SELF_HOST_MODE", "false");
    (env as Record<string, unknown>).OPENAI_API_KEY = "server";
    adapterMocks.blocked.mockResolvedValueOnce(true);
    expect(await (await post()).json()).toEqual({
      success: true,
      data: { objectLabel: null, candidates: [], source: "fallback" },
    });
    expect(adapterMocks.blocked).toHaveBeenCalledWith("user-1");
    expect(adapterMocks.createOpenAIResponsesAdapter).not.toHaveBeenCalled();
  });

  it("uses the personal vision key before the server key", async () => {
    (env as Record<string, unknown>).OPENAI_API_KEY = "sk-server";
    adapterMocks.byok.mockResolvedValueOnce({ openaiApiKey: "sk-user" });
    expect((await post()).status).toBe(200);
    expect(adapterMocks.byok).toHaveBeenCalledWith("user-1");
    expect(adapterMocks.createOpenAIResponsesAdapter.mock.calls[0][0].client.apiKey).toBe(
      "sk-user",
    );
  });

  it("recognizes the object with only OPENAI_API_KEY configured", async () => {
    (env as Record<string, unknown>).OPENAI_API_KEY = "sk-openai-only";
    (env as Record<string, unknown>).OPENAI_BASE_URL = "https://openrouter.ai/api/v1";
    (env as Record<string, unknown>).OPENAI_MODEL = "openai/gpt-4o";

    const response = await post();
    const json = (await response.json()) as { data: Record<string, unknown> };

    expect(json.data).toMatchObject({ objectLabel: "mug", source: "vision" });
    expect(adapterMocks.createAnthropicMessagesAdapter).not.toHaveBeenCalled();
    const { client, model } = adapterMocks.createOpenAIResponsesAdapter.mock.calls[0][0];
    expect(client.apiKey).toBe("sk-openai-only");
    expect(client.baseURL).toBe("https://openrouter.ai/api/v1");
    expect(model).toBe("openai/gpt-4o");
  });

  it("recognizes with only ANTHROPIC_API_KEY on self-host", async () => {
    (env as Record<string, unknown>).ANTHROPIC_API_KEY = "sk-ant-only";

    const json = (await (await post()).json()) as { data: Record<string, unknown> };

    expect(json.data.source).toBe("vision");
    expect(adapterMocks.createOpenAIResponsesAdapter).not.toHaveBeenCalled();
    expect(adapterMocks.createAnthropicMessagesAdapter).toHaveBeenCalledOnce();
  });

  it("falls back cleanly when no provider is configured", async () => {
    const json = (await (await post()).json()) as { data: Record<string, unknown> };

    expect(json.data).toEqual({ objectLabel: null, candidates: [], source: "fallback" });
    expect(adapterMocks.createOpenAIResponsesAdapter).not.toHaveBeenCalled();
    expect(adapterMocks.createAnthropicMessagesAdapter).not.toHaveBeenCalled();
  });
});
