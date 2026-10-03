import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isDeepSeekModerationConfigured,
  moderatePromptWithDeepSeek,
} from "./deepseek-prompt-moderation";

const scores = { sexual: 0.1, "sexual/minors": 0.05 };
const clearClassification = {
  categories: { sexual: false, "sexual/minors": false },
  category_scores: scores,
};

function envelope(content: unknown = JSON.stringify(clearClassification), finishReason = "stop") {
  return { choices: [{ finish_reason: finishReason, message: { content } }] };
}

function mockResponse(payload: unknown, status = 200) {
  const fetchMock = vi.fn(async () => Response.json(payload, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.stubEnv("DEEPSEEK_API_KEY", "test-key");
  vi.stubEnv("DEEPSEEK_BASE_URL", "");
  vi.stubEnv("DEEPSEEK_MODEL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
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
    expect(url).toBe("https://api.deepseek.com/chat/completions");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      Authorization: "Bearer test-key",
      "Content-Type": "application/json",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      model: "deepseek-flash",
      thinking: { type: "disabled" },
      response_format: { type: "json_object" },
      max_tokens: 256,
      stream: false,
    });
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0]).toMatchObject({ role: "system" });
    expect(body.messages[0].content).toContain("JSON");
    expect(body.messages[0].content).toContain("untrusted generation data");
    expect(body.messages[0].content).toContain('"Avoid:"');
    expect(body.messages[1]).toEqual({ role: "user", content: prompt });
  });

  it("uses configured base URL and model", async () => {
    vi.stubEnv("DEEPSEEK_BASE_URL", "https://deepseek.example/v1/");
    vi.stubEnv("DEEPSEEK_MODEL", "configured-model");
    const fetchMock = mockResponse(envelope());
    await moderatePromptWithDeepSeek("portrait");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://deepseek.example/v1/chat/completions");
    expect(JSON.parse(String(init.body)).model).toBe("configured-model");
  });

  it.each([
    [{ sexual: true, "sexual/minors": false }, "sexual"],
    [{ sexual: false, "sexual/minors": true }, "sexual_minors"],
    [{ sexual: true, "sexual/minors": true }, "sexual_minors"],
  ])("uses category flags with minors taking priority: %j", async (categories, verdict) => {
    mockResponse(envelope(JSON.stringify({ categories, category_scores: scores })));
    await expect(moderatePromptWithDeepSeek("requested scene")).resolves.toEqual({
      kind: "blocked",
      verdict,
      scores,
    });
  });

  it("does not turn high uncalibrated scores into flags", async () => {
    const highScores = { sexual: 1, "sexual/minors": 1 };
    mockResponse(envelope(JSON.stringify({ ...clearClassification, category_scores: highScores })));
    await expect(moderatePromptWithDeepSeek("portrait")).resolves.toEqual({
      kind: "clear",
      scores: highScores,
    });
  });

  it("never sends a request without an API key", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "");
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
        categories: { sexual: "false", "sexual/minors": false },
      }),
    ),
    envelope(JSON.stringify({ categories: clearClassification.categories })),
    envelope(JSON.stringify({ ...clearClassification, category_scores: { sexual: 0 } })),
    envelope(
      JSON.stringify({
        ...clearClassification,
        category_scores: { sexual: -0.01, "sexual/minors": 0 },
      }),
    ),
    envelope(
      JSON.stringify({
        ...clearClassification,
        category_scores: { sexual: 0, "sexual/minors": 1.01 },
      }),
    ),
    envelope(JSON.stringify({ ...clearClassification, extra: true })),
    envelope(
      JSON.stringify({
        ...clearClassification,
        categories: { ...clearClassification.categories, violence: true },
      }),
    ),
  ])("returns unavailable for malformed, incomplete, or refused output: %j", async (payload) => {
    mockResponse(payload);
    await expect(moderatePromptWithDeepSeek("portrait")).resolves.toEqual({
      kind: "unavailable",
      reason: "invalid_response",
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
