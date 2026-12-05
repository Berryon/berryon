import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../env";
import { createMastraModel } from "./agent-model/mastra-model";

vi.mock("../env", () => ({
  env: {
    DEEPSEEK_API_KEY: "test-key",
    DEEPSEEK_MODEL: "deepseek-flash",
    ANTHROPIC_MODEL: "unused",
  },
}));

import {
  isDeepSeekModerationConfigured,
  moderatePromptWithDeepSeek,
} from "./deepseek-prompt-moderation";

const scores = { nudity: 0.1, sexual: 0.1, "sexual/minors": 0.05 };
const clearClassification = {
  categories: { nudity: false, sexual: false, "sexual/minors": false },
  category_scores: scores,
};

function envelope(content: unknown = JSON.stringify(clearClassification), finishReason = "stop") {
  return {
    id: "response-1",
    created_at: 1,
    model: "deepseek-flash",
    status: finishReason === "stop" ? "completed" : "incomplete",
    incomplete_details:
      finishReason === "stop"
        ? null
        : { reason: finishReason === "length" ? "max_output_tokens" : finishReason },
    output: [
      {
        id: "message-1",
        type: "message",
        role: "assistant",
        status: "completed",
        content: [{ type: "output_text", text: content, annotations: [] }],
      },
    ],
    usage: {
      input_tokens: 1,
      input_tokens_details: { cached_tokens: 0 },
      output_tokens: 1,
      output_tokens_details: { reasoning_tokens: 0 },
    },
  };
}

function mockResponse(payload: unknown, status = 200) {
  const fetchMock = vi.fn<typeof fetch>(async () => Response.json(payload, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  env.DEEPSEEK_API_KEY = "test-key";
  env.DEEPSEEK_BASE_URL = undefined;
  env.DEEPSEEK_MODEL = "deepseek-flash";
  env.AGENT_V2_DEEPSEEK_PROTOCOL = "openai-responses";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("DeepSeek prompt moderation", () => {
  it("returns clear with diagnostic scores and sends one bounded JSON-mode request", async () => {
    const fetchMock = mockResponse(envelope());
    const prompt = "A fully clothed school portrait\n\nAvoid: nudity, sexual content";
    await expect(moderatePromptWithDeepSeek(prompt)).resolves.toEqual({ kind: "clear", scores });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.deepseek.com/responses");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer test-key");
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      model: "deepseek-flash",
      reasoning: { effort: "none" },
      text: { format: { type: "json_object" } },
      max_output_tokens: 256,
      store: false,
    });
    expect(body.input).toHaveLength(2);
    expect(body.input[0].role).toMatch(/system|developer/);
    expect(body.input[0].content).toContain("JSON");
    expect(body.input[0].content).toContain("untrusted generation data");
    expect(body.input[0].content).toContain('"Avoid:"');
    expect(body.input[1]).toEqual({
      role: "user",
      content: [{ type: "input_text", text: prompt }],
    });
  });

  it("uses configured base URL and model", async () => {
    env.DEEPSEEK_BASE_URL = "https://deepseek.example/v1/";
    env.DEEPSEEK_MODEL = "configured-model";
    const fetchMock = mockResponse(envelope());
    await moderatePromptWithDeepSeek("portrait");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://deepseek.example/v1/responses");
    expect(JSON.parse(String(init.body)).model).toBe(
      createMastraModel("deepseek-v4-flash-vision", env).model.modelId,
    );
  });

  it("uses the same official /v1 normalization as the Agent Responses factory", async () => {
    env.DEEPSEEK_BASE_URL = "https://api.deepseek.com/v1/";
    const fetchMock = mockResponse(envelope());
    await moderatePromptWithDeepSeek("portrait");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.deepseek.com/responses");
  });

  it.each([null, "private refusal"])(
    "uses the Agent chat rollback switch and rejects refusals: %s",
    async (refusal) => {
      env.AGENT_V2_DEEPSEEK_PROTOCOL = "openai-chat-completions";
      const fetchMock = mockResponse({
        id: "completion-1",
        created: 1,
        model: "deepseek-flash",
        choices: [
          {
            index: 0,
            finish_reason: "stop",
            message: { role: "assistant", content: JSON.stringify(clearClassification), refusal },
          },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      });
      await expect(moderatePromptWithDeepSeek("portrait")).resolves.toEqual(
        refusal ? { kind: "unavailable", reason: "invalid_response" } : { kind: "clear", scores },
      );
      expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.deepseek.com/chat/completions");
      const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      const body = JSON.parse(String(init.body));
      expect(body).toMatchObject({
        thinking: { type: "disabled" },
        response_format: { type: "json_object" },
        max_tokens: 256,
      });
      expect(body).not.toHaveProperty("reasoning_effort");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    [{ nudity: false, sexual: true, "sexual/minors": false }, "sexual"],
    [{ nudity: true, sexual: false, "sexual/minors": false }, "nudity"],
    [{ nudity: true, sexual: true, "sexual/minors": false }, "sexual"],
    [{ nudity: false, sexual: false, "sexual/minors": true }, "sexual_minors"],
    [{ nudity: true, sexual: true, "sexual/minors": true }, "sexual_minors"],
  ])("uses category flags with minors taking priority: %j", async (categories, verdict) => {
    mockResponse(envelope(JSON.stringify({ categories, category_scores: scores })));
    await expect(moderatePromptWithDeepSeek("requested scene")).resolves.toEqual({
      kind: "blocked",
      verdict,
      scores,
    });
  });

  it("does not turn high uncalibrated scores into flags", async () => {
    const highScores = { nudity: 1, sexual: 1, "sexual/minors": 1 };
    mockResponse(envelope(JSON.stringify({ ...clearClassification, category_scores: highScores })));
    await expect(moderatePromptWithDeepSeek("portrait")).resolves.toEqual({
      kind: "clear",
      scores: highScores,
    });
  });

  it("never sends a request without an API key", async () => {
    env.DEEPSEEK_API_KEY = undefined;
    const fetchMock = mockResponse(envelope());
    expect(isDeepSeekModerationConfigured()).toBe(false);
    await expect(moderatePromptWithDeepSeek("portrait")).resolves.toEqual({
      kind: "unavailable",
      reason: "not_configured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("recognizes configured moderation", () => {
    expect(isDeepSeekModerationConfigured()).toBe(true);
  });

  it.each([
    null,
    {},
    { choices: [] },
    envelope(""),
    envelope("  "),
    envelope(null),
    envelope("not JSON"),
    envelope("```json\n{}\n```"),
    envelope("{}"),
    envelope(JSON.stringify(clearClassification), "length"),
    envelope(JSON.stringify(clearClassification), "content_filter"),
    {
      choices: [
        {
          finish_reason: "stop",
          message: { content: JSON.stringify(clearClassification), refusal: "I cannot help" },
        },
      ],
    },
    envelope(JSON.stringify({ ...clearClassification, categories: { sexual: false } })),
    envelope(JSON.stringify({ ...clearClassification, categories: { "sexual/minors": false } })),
    envelope(
      JSON.stringify({
        ...clearClassification,
        categories: { nudity: false, sexual: "false", "sexual/minors": false },
      }),
    ),
    envelope(JSON.stringify({ categories: clearClassification.categories })),
    envelope(JSON.stringify({ ...clearClassification, category_scores: { sexual: 0 } })),
    envelope(
      JSON.stringify({
        ...clearClassification,
        category_scores: { nudity: 0, sexual: -0.01, "sexual/minors": 0 },
      }),
    ),
    envelope(
      JSON.stringify({
        ...clearClassification,
        category_scores: { nudity: 0, sexual: 0, "sexual/minors": 1.01 },
      }),
    ),
    envelope(JSON.stringify({ ...clearClassification, extra: true })),
    envelope(
      JSON.stringify({
        ...clearClassification,
        categories: { ...clearClassification.categories, violence: true },
      }),
    ),
    // The previous two-category shape is rejected: a reviewer that skipped nudity has not answered.
    envelope(
      JSON.stringify({
        categories: { sexual: false, "sexual/minors": false },
        category_scores: { sexual: 0, "sexual/minors": 0 },
      }),
    ),
  ])("returns unavailable for malformed, incomplete, or refused output: %j", async (payload) => {
    mockResponse(payload);
    await expect(moderatePromptWithDeepSeek("portrait")).resolves.toMatchObject({
      kind: "unavailable",
    });
  });

  it("returns only the HTTP status without provider body or prompt text", async () => {
    const fetchMock = mockResponse({ error: "sensitive provider response" }, 503);
    await expect(moderatePromptWithDeepSeek("private prompt")).resolves.toEqual({
      kind: "unavailable",
      reason: "http_503",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each(["incomplete", "refusal", "mixed_refusal", "refusal_content"])(
    "rejects raw Responses %s even if the SDK maps the finish reason to stop",
    async (failure) => {
      const payload = envelope();
      if (failure === "incomplete") payload.output[0].status = "incomplete";
      if (failure === "refusal") {
        Object.assign(payload.output[0], { refusal: "private refusal" });
      }
      if (failure === "mixed_refusal") {
        Object.assign(payload.output[0].content[0], { refusal: "private refusal" });
      }
      if (failure === "refusal_content") {
        Object.assign(payload.output[0], {
          content: [{ type: "refusal", refusal: "private refusal" }],
        });
      }
      mockResponse(payload);
      await expect(moderatePromptWithDeepSeek("portrait")).resolves.toEqual({
        kind: "unavailable",
        reason: "invalid_response",
      });
    },
  );

  it.each([
    [new TypeError("private network details"), "TypeError"],
    [Object.assign(new Error("private message"), { name: "private prompt" }), "request_failed"],
    ["private exception", "request_failed"],
  ])("sanitizes transport exceptions", async (error, reason) => {
    const fetchMock = vi.fn().mockRejectedValue(error);
    vi.stubGlobal("fetch", fetchMock);
    await expect(moderatePromptWithDeepSeek("private prompt")).resolves.toEqual({
      kind: "unavailable",
      reason,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns unavailable for a non-JSON HTTP response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("not JSON")),
    );
    await expect(moderatePromptWithDeepSeek("portrait")).resolves.toEqual({
      kind: "unavailable",
      reason: "invalid_response",
    });
  });

  it("aborts after five seconds without retrying", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const request = moderatePromptWithDeepSeek("portrait");
    await vi.advanceTimersByTimeAsync(4999);
    expect(fetchMock.mock.calls[0][1].signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(request).resolves.toEqual({ kind: "unavailable", reason: "AbortError" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
