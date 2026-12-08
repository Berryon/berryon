import { generateText } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createMastraModel,
  getDeepSeekOptions,
  normalizeAgentV2Model,
  resolveAgentRuntimeSelection,
} from "./mastra-model";

import { toMastraMessages } from "./mastra-runtime-result";
import { preparePinModelViews } from "./pin-model-views";
import { pinnedModelInput } from "./pin-model-views.test-helpers";

vi.mock("../../db", () => ({ db: {} }));

const BASE_ENV = {
  AGENT_MODEL_PROTOCOL: "anthropic-messages" as const,
  AGENT_V2_DEEPSEEK_PROTOCOL: "openai-chat-completions" as const,
  ANTHROPIC_API_KEY: "minimax-key",
  ANTHROPIC_BASE_URL: "https://api.minimaxi.example/anthropic",
  ANTHROPIC_MODEL: "MiniMax-M3",
  DEEPSEEK_API_KEY: "deepseek-key",
  DEEPSEEK_BASE_URL: "https://api.deepseek.example/v1/",
  DEEPSEEK_MODEL: "deepseek-flash",
};

function createSelfHostAnthropicOnly(overrides: Partial<typeof BASE_ENV> = {}) {
  vi.stubEnv("SELF_HOST_MODE", "true");
  return createMastraModel("deepseek-v4-flash-vision", {
    ...BASE_ENV,
    DEEPSEEK_API_KEY: undefined,
    ...overrides,
  });
}

describe("createMastraModel", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each(["anthropic-messages", "openai-responses", "openai-chat-completions"] as const)(
    "expands pin views in the final %s HTTP payload and redacts rejected requests",
    async (protocol) => {
      const fixture = await pinnedModelInput("pin-owner");
      const model =
        protocol === "anthropic-messages"
          ? createSelfHostAnthropicOnly()
          : createMastraModel("deepseek-v4-flash-vision", {
              ...BASE_ENV,
              AGENT_V2_DEEPSEEK_PROTOCOL: protocol,
            });
      const prepared = preparePinModelViews(
        model.model,
        {
          initialMessages: fixture.initialMessages,
          system: [],
          tools: [],
          maxOutputTokens: 128,
          disableParallelToolCalls: true,
        },
        "pin-run",
        fixture.images,
      );
      const dataUrls = fixture.bytes.map((data) => `data:image/jpeg;base64,${data}`);
      const send = vi.fn(async (_input: unknown, _init: RequestInit) =>
        Response.json(
          { error: { type: "invalid_request_error", message: `Invalid image ${dataUrls[0]}` } },
          { status: 400 },
        ),
      );
      vi.stubGlobal("fetch", send);
      await expect(
        generateText({
          model: prepared.model,
          messages: toMastraMessages(prepared.request.initialMessages),
          maxRetries: 0,
        }),
      ).rejects.toMatchObject({
        message: expect.not.stringContaining(fixture.bytes[0]),
      });
      expect(send).toHaveBeenCalledOnce();
      const body = JSON.parse(String(send.mock.calls[0][1].body));
      const message = (body.input ?? body.messages).find(
        (item: { role: string }) => item.role === "user",
      );
      const parts = message.content.filter((p: { type: string }) =>
        ["image", "input_image", "image_url"].includes(p.type),
      );
      if (protocol === "anthropic-messages") {
        expect(parts.map((part: { source: unknown }) => part.source)).toEqual([
          { type: "url", url: fixture.url },
          ...fixture.bytes.map((data) => ({ type: "base64", media_type: "image/jpeg", data })),
        ]);
      } else {
        expect(
          parts.map((part: { image_url: string | { url: string } }) =>
            typeof part.image_url === "string" ? part.image_url : part.image_url.url,
          ),
        ).toEqual([fixture.url, ...dataUrls]);
      }
      expect(JSON.stringify(body)).not.toContain("Berryon pin view");
    },
  );

  it("self-host with only an Anthropic-compatible key uses it and labels it by endpoint", () => {
    const compatible = createSelfHostAnthropicOnly();
    expect(compatible.identity).toEqual({
      provider: "anthropic-compatible",
      protocol: "anthropic-messages",
      model: "MiniMax-M3",
    });
    expect(compatible.model.modelId).toBe("MiniMax-M3");
    expect(compatible.model.supportedUrls).toEqual({
      "image/*": [expect.any(RegExp)],
      "application/pdf": [expect.any(RegExp)],
    });

    const official = createSelfHostAnthropicOnly({
      ANTHROPIC_BASE_URL: undefined,
      ANTHROPIC_MODEL: "",
    } as Partial<typeof BASE_ENV>);
    expect(official.identity).toEqual({
      provider: "anthropic",
      protocol: "anthropic-messages",
      model: "claude-sonnet-4-6",
    });
  });

  it("never routes Cloud to Anthropic-compatible endpoints", () => {
    vi.stubEnv("SELF_HOST_MODE", "false");
    expect(() =>
      createMastraModel("deepseek-v4-flash-vision", { ...BASE_ENV, DEEPSEEK_API_KEY: undefined }),
    ).toThrow("DeepSeek requires a non-blank DEEPSEEK_API_KEY");
    expect(createMastraModel("deepseek-v4-flash-vision", BASE_ENV).identity.provider).toBe(
      "deepseek",
    );
  });

  it("prefers DeepSeek over Anthropic in self-host when both keys are set", () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    expect(createMastraModel("deepseek-v4-flash-vision", BASE_ENV).identity.provider).toBe(
      "deepseek",
    );
  });

  it.each(["minimax-m3", "unknown", undefined, null])(
    "falls back to the default model for retired or missing choice %j",
    (value) => {
      expect(normalizeAgentV2Model(value)).toBe("deepseek-v4-flash-vision");
    },
  );

  it("keeps DeepSeek identity separate from its OpenAI-compatible protocol", () => {
    const config = createMastraModel("deepseek-v4-flash-vision", BASE_ENV);

    expect(config.identity).toEqual({
      provider: "deepseek",
      protocol: "openai-chat-completions",
      model: "deepseek-flash",
    });
    expect(config.model.provider).toBe("deepseek.chat");
    expect(config.model.modelId).toBe("deepseek-flash");
    expect(config.model.supportedUrls).toEqual({
      "image/*": [expect.any(RegExp)],
    });
  });

  it("can route the same DeepSeek model through Responses without changing image URLs", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "response-1",
          created_at: 1,
          model: "deepseek-flash",
          output: [],
          usage: {
            input_tokens: 1,
            input_tokens_details: { cached_tokens: 0 },
            output_tokens: 1,
            output_tokens_details: { reasoning_tokens: 0 },
          },
        }),
        { headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const config = createMastraModel("deepseek-v4-flash-vision", {
      ...BASE_ENV,
      AGENT_V2_DEEPSEEK_PROTOCOL: "openai-responses",
      DEEPSEEK_BASE_URL: "https://api.deepseek.com/v1/",
    });

    await config.model.doGenerate({
      prompt: [
        {
          role: "user",
          content: [
            { type: "text", text: "Inspect this canvas image." },
            {
              type: "file",
              data: { type: "url", url: new URL("https://img.berryon.ai/project/final.webp") },
              mediaType: "image/webp",
            },
          ],
        },
      ],
      providerOptions: getDeepSeekOptions(undefined, "openai-responses"),
    });

    expect(config.identity.protocol).toBe("openai-responses");
    expect(config.model.provider).toBe("deepseek.responses");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.deepseek.com/responses");
    const request = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(request.input[0].content).toContainEqual({
      type: "input_image",
      image_url: "https://img.berryon.ai/project/final.webp",
    });
    expect(request.model).toBe("deepseek-flash");
    expect(request.reasoning).toEqual({ effort: "low", summary: "detailed" });
    expect(request.store).toBe(false);
    expect(JSON.stringify(request)).not.toContain("base64");
  });

  it("sends DeepSeek image URLs through the final OpenAI-compatible request", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "completion-1",
          created: 1,
          model: "deepseek-flash",
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: "Observed." },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const config = createMastraModel("deepseek-v4-flash-vision", BASE_ENV);

    await config.model.doGenerate({
      prompt: [
        {
          role: "user",
          content: [
            { type: "text", text: "Inspect this canvas image." },
            {
              type: "file",
              data: { type: "url", url: new URL("https://img.berryon.ai/project/final.webp") },
              mediaType: "image/webp",
            },
          ],
        },
      ],
      providerOptions: { openai: { reasoningEffort: "none" } },
    });

    const request = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(request.messages[0].content).toContainEqual({
      type: "image_url",
      image_url: { url: "https://img.berryon.ai/project/final.webp" },
    });
    expect(request.thinking).toEqual({ type: "disabled" });
    expect(request).not.toHaveProperty("reasoning_effort");
    expect(JSON.stringify(request)).not.toContain("base64");
  });

  it("retries one transient DeepSeek remote-image download failure without converting to base64", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              message:
                ".messages[1].image[0]: Failed to download image from https://img.berryon.ai/project/final.webp",
              type: "invalid_request_error",
            },
          }),
          { status: 400, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "completion-2",
            created: 1,
            model: "deepseek-flash",
            choices: [
              {
                index: 0,
                message: { role: "assistant", content: "Observed after retry." },
                finish_reason: "stop",
              },
            ],
            usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
          }),
          { headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const config = createMastraModel("deepseek-v4-flash-vision", BASE_ENV);

    await config.model.doGenerate({
      prompt: [
        {
          role: "user",
          content: [
            { type: "text", text: "Inspect this canvas image." },
            {
              type: "file",
              data: { type: "url", url: new URL("https://img.berryon.ai/project/final.webp") },
              mediaType: "image/webp",
            },
          ],
        },
      ],
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(fetchMock.mock.calls.map((call) => call[1]?.body))).not.toContain(
      "base64",
    );
  });

  it("uses low reasoning for chat and disables it for deterministic tool work", () => {
    expect(getDeepSeekOptions()).toEqual({
      openai: { forceReasoning: true, reasoningEffort: "low", store: false },
    });
    expect(getDeepSeekOptions("update_script")).toEqual({
      openai: { forceReasoning: true, reasoningEffort: "none", store: false },
    });
    expect(getDeepSeekOptions("arrange_shapes")).toEqual({
      openai: { forceReasoning: true, reasoningEffort: "none", store: false },
    });
  });

  it.each([undefined, "", " \t\n "])(
    "rejects default and explicit DeepSeek with key %j even when MiniMax is configured",
    (apiKey) => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      const env = { ...BASE_ENV, DEEPSEEK_API_KEY: apiKey };
      vi.stubEnv("SELF_HOST_MODE", "false");
      const selection = resolveAgentRuntimeSelection({});
      expect(selection).toEqual({ engine: "mastra", model: "deepseek-v4-flash-vision" });
      if (selection.engine !== "mastra") throw new Error("Expected Mastra selection");
      expect(() => createMastraModel(selection.model, env)).toThrow(
        "DeepSeek requires a non-blank DEEPSEEK_API_KEY",
      );
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("uses the official DeepSeek endpoint when no override is configured", () => {
    const config = createMastraModel("deepseek-v4-flash-vision", {
      ...BASE_ENV,
      DEEPSEEK_BASE_URL: undefined,
    });

    expect(config.model.provider).toBe("deepseek.chat");
  });

  it("defaults Agent V2 DeepSeek to Responses without changing the legacy protocol", () => {
    const {
      AGENT_MODEL_PROTOCOL: _legacyProtocol,
      AGENT_V2_DEEPSEEK_PROTOCOL: _v2Protocol,
      ...env
    } = BASE_ENV;
    const config = createMastraModel("deepseek-v4-flash-vision", env);

    expect(config.identity.protocol).toBe("openai-responses");
    expect(config.model.provider).toBe("deepseek.responses");
  });

  it.each([{}, { agentEngine: "mastra" as const }])(
    "defaults omitted model selection to Mastra DeepSeek for %j",
    (input) => {
      expect(resolveAgentRuntimeSelection(input)).toEqual({
        engine: "mastra",
        model: "deepseek-v4-flash-vision",
      });
    },
  );

  it("keeps the explicit legacy engine selection", () => {
    expect(resolveAgentRuntimeSelection({ agentEngine: "legacy" })).toEqual({
      engine: "legacy",
      model: null,
    });
  });

  it("routes OPENAI_API_KEY + OPENAI_BASE_URL='https://api.deepseek.com' + OPENAI_MODEL='deepseek-chat' via /v1/chat/completions", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "completion-openai-compat-1",
          created: 1,
          model: "deepseek-chat",
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: "Ready." },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const config = createMastraModel("deepseek-v4-flash-vision", {
      ...BASE_ENV,
      DEEPSEEK_API_KEY: undefined,
      OPENAI_API_KEY: "sk-openai-deepseek-test",
      OPENAI_BASE_URL: "https://api.deepseek.com",
      OPENAI_MODEL: "deepseek-chat",
    });

    expect(config.identity).toEqual({
      provider: "deepseek",
      protocol: "openai-chat-completions",
      model: "deepseek-chat",
    });

    await config.model.doGenerate({
      prompt: [{ role: "user", content: [{ type: "text", text: "Ping" }] }],
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.deepseek.com/v1/chat/completions");
    const request = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(request.model).toBe("deepseek-chat");
  });

  it("preserves custom /api/v1 base paths and prioritizes OPENAI_API_KEY in self-host mode", async () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "completion-openrouter-1",
          created: 1,
          model: "openai/gpt-4o",
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: "Ready." },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const config = createMastraModel("deepseek-v4-flash-vision", {
      ...BASE_ENV,
      OPENAI_API_KEY: "sk-openrouter-test",
      OPENAI_BASE_URL: "https://openrouter.ai/api/v1/",
      OPENAI_MODEL: "openai/gpt-4o",
    });

    expect(config.identity).toEqual({
      provider: "openai-compatible",
      protocol: "openai-chat-completions",
      model: "openai/gpt-4o",
    });

    await config.model.doGenerate({
      prompt: [{ role: "user", content: [{ type: "text", text: "Ping" }] }],
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://openrouter.ai/api/v1/chat/completions");
  });
});
