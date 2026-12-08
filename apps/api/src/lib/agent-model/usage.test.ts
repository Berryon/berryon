import { afterEach, describe, expect, it, vi } from "vitest";
import { createMastraModel } from "./mastra-model";
import { readStepUsage, type StepUsageSource } from "./usage";

vi.mock("../../db", () => ({ db: {} }));

// Usage objects recorded from DeepSeek completions (values shortened, field names unchanged).
const DEEPSEEK_CHAT_USAGE = {
  prompt_tokens: 2000,
  completion_tokens: 150,
  total_tokens: 2150,
  prompt_tokens_details: { cached_tokens: 1792 },
  completion_tokens_details: { reasoning_tokens: 40 },
  prompt_cache_hit_tokens: 1792,
  prompt_cache_miss_tokens: 208,
  server_tool_use: { tool_search: 1, tool_fetch: 2 },
};

const ENV = {
  ANTHROPIC_MODEL: "unused",
  DEEPSEEK_API_KEY: "test-key",
  DEEPSEEK_MODEL: "deepseek-flash",
};

const EXPECTED = {
  inputTokens: 2000,
  outputTokens: 150,
  cacheReadInputTokens: 1792,
  cacheMissInputTokens: 208,
  reasoningTokens: 40,
  serverToolUse: { toolSearch: 1, toolFetch: 2 },
};

// Chat completion schemas drop `server_tool_use`, so only the counts the SDK maps survive.
const { serverToolUse: _serverToolUse, ...CHAT_EXPECTED } = EXPECTED;

type ModelUsage = {
  inputTokens: { total?: number; cacheRead?: number; cacheWrite?: number };
  outputTokens: { total?: number; reasoning?: number };
};

/** Mirrors how Mastra reports a step: flat counts plus the model-level usage under `raw`. */
function asMastraStepUsage(usage: ModelUsage): StepUsageSource {
  return {
    inputTokens: usage.inputTokens.total,
    outputTokens: usage.outputTokens.total,
    reasoningTokens: usage.outputTokens.reasoning,
    cachedInputTokens: usage.inputTokens.cacheRead,
    cacheCreationInputTokens: usage.inputTokens.cacheWrite,
    raw: usage,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readStepUsage", () => {
  it("returns null without usage", () => {
    expect(readStepUsage(undefined)).toBeNull();
  });

  it("reads DeepSeek cache hit, miss, reasoning and server tool counts from provider usage", () => {
    const usage = readStepUsage({
      inputTokens: 2000,
      outputTokens: 150,
      reasoningTokens: 40,
      // The SDK maps only `cached_tokens`; DeepSeek's own field is what matters here.
      cachedInputTokens: 0,
      raw: {
        inputTokens: { total: 2000, noCache: 2000, cacheRead: 0 },
        outputTokens: { total: 150, text: 110, reasoning: 40 },
        raw: DEEPSEEK_CHAT_USAGE,
      },
    });

    expect(usage).toEqual(expect.objectContaining(EXPECTED));
  });

  it("derives the miss count when the provider reports only cached tokens", () => {
    expect(
      readStepUsage({
        inputTokens: 1000,
        outputTokens: 20,
        cachedInputTokens: 600,
        raw: { inputTokens: { total: 1000, cacheRead: 600 }, raw: { prompt_tokens: 1000 } },
      }),
    ).toEqual(expect.objectContaining({ cacheReadInputTokens: 600, cacheMissInputTokens: 400 }));
  });

  it("omits server tool counts when the provider reports none", () => {
    expect(readStepUsage({ inputTokens: 5, outputTokens: 1 })?.serverToolUse).toBeUndefined();
  });
});

describe("DeepSeek usage through the model", () => {
  it("keeps cache hits from a chat completion response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          id: "chatcmpl-1",
          object: "chat.completion",
          created: 1,
          model: "deepseek-flash",
          choices: [
            {
              index: 0,
              finish_reason: "stop",
              message: { role: "assistant", content: "Hello" },
            },
          ],
          usage: DEEPSEEK_CHAT_USAGE,
        }),
      ),
    );
    const { model } = createMastraModel("deepseek-v4-flash-vision", {
      ...ENV,
      AGENT_V2_DEEPSEEK_PROTOCOL: "openai-chat-completions",
    });

    const result = await model.doGenerate({
      prompt: [{ role: "user", content: [{ type: "text", text: "Hi" }] }],
    });

    expect(readStepUsage(asMastraStepUsage(result.usage))).toEqual(
      expect.objectContaining(CHAT_EXPECTED),
    );
  });

  it("keeps cache hits from a chat completion stream split across network chunks", async () => {
    const events = [
      {
        id: "chatcmpl-1",
        object: "chat.completion.chunk",
        created: 1,
        model: "deepseek-flash",
        choices: [
          { index: 0, delta: { role: "assistant", content: "Hello" }, finish_reason: null },
        ],
      },
      {
        id: "chatcmpl-1",
        object: "chat.completion.chunk",
        created: 1,
        model: "deepseek-flash",
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
        usage: DEEPSEEK_CHAT_USAGE,
      },
    ];
    const body = `${events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("")}data: [DONE]\n\n`;
    const encoder = new TextEncoder();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const bytes = encoder.encode(body);
        const cut = body.indexOf("prompt_cache_hit_tokens") + 7;
        return new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(bytes.slice(0, cut));
              controller.enqueue(bytes.slice(cut));
              controller.close();
            },
          }),
          { headers: { "content-type": "text/event-stream" } },
        );
      }),
    );
    const { model } = createMastraModel("deepseek-v4-flash-vision", {
      ...ENV,
      AGENT_V2_DEEPSEEK_PROTOCOL: "openai-chat-completions",
    });

    const { stream } = await model.doStream({
      prompt: [{ role: "user", content: [{ type: "text", text: "Hi" }] }],
    });
    const parts = [];
    for (const reader = stream.getReader(); ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
    }
    const finish = parts.find((part) => part.type === "finish");
    if (finish?.type !== "finish") throw new Error("Stream did not finish");

    expect(readStepUsage(asMastraStepUsage(finish.usage))).toEqual(
      expect.objectContaining(CHAT_EXPECTED),
    );
  });

  it("keeps the whole raw usage from a responses payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          id: "response-1",
          created_at: 1,
          model: "deepseek-flash",
          status: "completed",
          incomplete_details: null,
          output: [
            {
              id: "message-1",
              type: "message",
              role: "assistant",
              status: "completed",
              content: [{ type: "output_text", text: "Hello", annotations: [] }],
            },
          ],
          usage: {
            input_tokens: 2000,
            output_tokens: 150,
            total_tokens: 2150,
            output_tokens_details: { reasoning_tokens: 40 },
            prompt_cache_hit_tokens: 1792,
            prompt_cache_miss_tokens: 208,
            server_tool_use: { tool_search: 1, tool_fetch: 2 },
          },
        }),
      ),
    );
    const { model } = createMastraModel("deepseek-v4-flash-vision", {
      ...ENV,
      AGENT_V2_DEEPSEEK_PROTOCOL: "openai-responses",
    });

    const result = await model.doGenerate({
      prompt: [{ role: "user", content: [{ type: "text", text: "Hi" }] }],
    });

    expect(readStepUsage(asMastraStepUsage(result.usage))).toEqual(
      expect.objectContaining(EXPECTED),
    );
  });
});
