import { APICallError, wrapLanguageModel } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMastraModel, getDeepSeekOptions } from "./mastra-model";
import {
  buildRemoteImageRetryBody,
  inlineImageErrorMiddleware,
  redactInlineImageError,
} from "./remote-image-retry";

const modelLogs = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn() }));
vi.mock("../logger", () => ({ appLogger: { child: () => modelLogs } }));

const imageUrl = "https://media.berryon.art/generation-results/task/attempt/0";
const otherImageUrl = "https://img.berryon.art/projects/project/images/reference.png";
const dataUrl = "data:image/png;base64,cG5n";
const failureBody = JSON.stringify({
  error: { message: `Failed to download image from ${imageUrl}`, type: "invalid_request_error" },
});
const env = {
  ANTHROPIC_MODEL: "MiniMax-M3",
  DEEPSEEK_API_KEY: "test-key",
  DEEPSEEK_BASE_URL: "https://deepseek.invalid",
  DEEPSEEK_MODEL: "deepseek-flash",
};
const protocols = ["openai-chat-completions", "openai-responses"] as const;

function failure(body = failureBody, extraHeaders: Record<string, string> = {}) {
  return new Response(body, {
    status: 400,
    headers: { "content-type": "application/json", ...extraHeaders },
  });
}

function success(protocol: (typeof protocols)[number]) {
  const common = { id: "response-1", model: "deepseek-flash" };
  if (protocol === "openai-responses") {
    return Response.json({
      ...common,
      created_at: 1,
      output: [],
      usage: { input_tokens: 1, output_tokens: 1 },
    });
  }
  return Response.json({
    ...common,
    created: 1,
    choices: [
      { index: 0, message: { role: "assistant", content: "Observed." }, finish_reason: "stop" },
    ],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  });
}

function sseResponse(events: Array<Record<string, unknown> & { type: string }>) {
  return new Response(
    events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""),
    { headers: { "content-type": "text/event-stream", "x-ds-trace-id": "stream-trace" } },
  );
}

function generate(
  config: ReturnType<typeof createMastraModel>,
  protocol: (typeof protocols)[number],
  abortSignal?: AbortSignal,
) {
  return config.model.doGenerate({
    prompt: [
      {
        role: "user",
        content: [
          { type: "text", text: `Preserve this literal URL: ${imageUrl}` },
          { type: "file", data: { type: "url", url: new URL(imageUrl) }, mediaType: "image/png" },
          {
            type: "file",
            data: { type: "url", url: new URL(otherImageUrl) },
            mediaType: "image/png",
          },
        ],
      },
    ],
    tools: [
      {
        type: "function",
        name: "inspect_image",
        description: "Inspect the referenced image",
        inputSchema: { type: "object", properties: { referenceId: { type: "string" } } },
      },
    ],
    maxOutputTokens: 321,
    providerOptions: getDeepSeekOptions("inspect_image", protocol),
    abortSignal,
  });
}

describe("DeepSeek remote image fallback", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  for (const protocol of protocols) {
    it.each([false, true])(
      `${protocol} replaces only the failed image and stops after the second request (failure=%s)`,
      async (finalFailure) => {
        const inlineFailure = failure(
          JSON.stringify({
            error: { message: `Invalid image: ${dataUrl}`, type: "invalid_request_error" },
          }),
          { "x-ds-trace-id": "inline-trace" },
        );
        const fetchMock = vi
          .fn()
          .mockResolvedValueOnce(failure())
          .mockResolvedValueOnce(finalFailure ? inlineFailure : success(protocol));
        vi.stubGlobal("fetch", fetchMock);
        const resolveImageDataUrl = vi.fn(async (_url: string, _signal?: AbortSignal) => dataUrl);
        const config = createMastraModel(
          "deepseek-v4-flash-vision",
          { ...env, AGENT_V2_DEEPSEEK_PROTOCOL: protocol },
          { resolveImageDataUrl, requestId: "request-1" },
        );

        const result = Promise.resolve(generate(config, protocol));
        if (finalFailure) {
          await expect(result).rejects.toMatchObject({
            statusCode: 400,
            responseHeaders: { "x-ds-trace-id": "inline-trace" },
            message: expect.stringContaining("[redacted-image-data]"),
          });
          const error: unknown = await result.catch((value: unknown) => value);
          expect(APICallError.isInstance(error)).toBe(true);
          expect(JSON.stringify(error)).not.toContain("cG5n");
          expect(JSON.stringify(error)).not.toContain("data:image/");
          expect(error).toHaveProperty("isRetryable", false);
          expect(error).toHaveProperty("requestBodyValues", undefined);
          expect(error).toHaveProperty("responseBody", undefined);
          expect(error).toHaveProperty("cause", undefined);
        } else await result;

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(resolveImageDataUrl).toHaveBeenCalledTimes(1);
        expect(resolveImageDataUrl.mock.calls[0]?.[0]).toBe(imageUrl);
        const firstBody = String(fetchMock.mock.calls[0]?.[1]?.body);
        const secondBody = String(fetchMock.mock.calls[1]?.[1]?.body);
        expect(firstBody).not.toContain("data:image/");
        const expected = JSON.parse(firstBody);
        if (protocol === "openai-responses") expected.input[0].content[1].image_url = dataUrl;
        else expected.messages[0].content[1].image_url.url = dataUrl;
        expect(JSON.parse(secondBody)).toEqual(expected);
        expect(secondBody).toContain(otherImageUrl);
        expect(secondBody).toContain(`Preserve this literal URL: ${imageUrl}`);
        expect(secondBody).toContain('"name":"inspect_image"');
        expect(modelLogs.warn).toHaveBeenCalledWith(
          expect.objectContaining({
            requestId: "request-1",
            stage: "initial_request",
            statusCode: 400,
            durationMs: expect.any(Number),
          }),
          "Agent model response headers received",
        );
        expect(modelLogs[finalFailure ? "warn" : "info"]).toHaveBeenCalledWith(
          expect.objectContaining({ requestId: "request-1", stage: "inline_retry" }),
          "Agent model response headers received",
        );
        const diagnostic = JSON.stringify([modelLogs.info.mock.calls, modelLogs.warn.mock.calls]);
        expect(diagnostic).not.toContain(imageUrl);
        expect(diagnostic).not.toContain(dataUrl);
      },
    );

    it.each(["unmatched", "unauthorized", "non-image"] as const)(
      `${protocol} does not retry an unsafe fallback (%s)`,
      async (kind) => {
        let errorBody = failureBody;
        if (kind === "unmatched") errorBody = failureBody.replace(imageUrl, `${imageUrl}/invented`);
        if (kind === "non-image")
          errorBody = JSON.stringify({ error: { message: "Invalid tools" } });
        const fetchMock = vi.fn().mockResolvedValueOnce(failure(errorBody));
        vi.stubGlobal("fetch", fetchMock);
        const resolveImageDataUrl = vi.fn(async () => {
          throw new Error("Media is not accessible");
        });
        const config = createMastraModel(
          "deepseek-v4-flash-vision",
          { ...env, AGENT_V2_DEEPSEEK_PROTOCOL: protocol },
          { resolveImageDataUrl },
        );

        await expect(generate(config, protocol)).rejects.toMatchObject({ statusCode: 400 });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(resolveImageDataUrl).toHaveBeenCalledTimes(kind === "unauthorized" ? 1 : 0);
      },
    );
  }

  it("correlates recovery failures without logging the raw resolver error", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(failure());
    vi.stubGlobal("fetch", fetchMock);
    const config = createMastraModel(
      "deepseek-v4-flash-vision",
      { ...env, AGENT_V2_DEEPSEEK_PROTOCOL: "openai-responses" },
      {
        requestId: "request-recovery",
        resolveImageDataUrl: async () => {
          throw new Error(`private-storage-error ${imageUrl} ${dataUrl}`);
        },
      },
    );
    await expect(generate(config, "openai-responses")).rejects.toMatchObject({ statusCode: 400 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(modelLogs.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: "request-recovery",
        stage: "image_recovery",
        reason: "image_resolution_failed",
        durationMs: expect.any(Number),
      }),
      "Agent remote image recovery failed",
    );
    const diagnostic = JSON.stringify(modelLogs.warn.mock.calls);
    expect(diagnostic).not.toContain("private-storage-error");
    expect(diagnostic).not.toContain(imageUrl);
    expect(diagnostic).not.toContain(dataUrl);
  });

  it("records a cancelled initial model request separately from image recovery", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn(async () => {
      controller.abort();
      controller.signal.throwIfAborted();
    });
    vi.stubGlobal("fetch", fetchMock);
    const resolveImageDataUrl = vi.fn(async () => dataUrl);
    const config = createMastraModel(
      "deepseek-v4-flash-vision",
      { ...env, AGENT_V2_DEEPSEEK_PROTOCOL: "openai-responses" },
      { resolveImageDataUrl, requestId: "request-cancelled" },
    );
    await expect(generate(config, "openai-responses", controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(resolveImageDataUrl).not.toHaveBeenCalled();
    expect(modelLogs.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: "request-cancelled",
        stage: "initial_request",
        reason: "aborted",
      }),
      "Agent model request failed",
    );
  });

  it("preserves retryable API error classification while dropping request and response data", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { message: "Provider unavailable" } }), {
          status: 503,
          headers: { "content-type": "application/json", "x-ds-trace-id": "retry-trace" },
        }),
      ),
    );
    const config = createMastraModel(
      "deepseek-v4-flash-vision",
      { ...env, AGENT_V2_DEEPSEEK_PROTOCOL: "openai-responses" },
      { resolveImageDataUrl: async () => dataUrl },
    );
    const error: unknown = await Promise.resolve(generate(config, "openai-responses")).catch(
      (value: unknown) => value,
    );
    expect(APICallError.isInstance(error)).toBe(true);
    expect(error).toMatchObject({
      statusCode: 503,
      isRetryable: true,
      responseHeaders: { "x-ds-trace-id": "retry-trace" },
      requestBodyValues: undefined,
      responseBody: undefined,
      cause: undefined,
    });
  });

  it("sanitizes an HTTP 200 SSE error thrown before the stream starts", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(failure())
      .mockResolvedValueOnce(
        sseResponse([
          { type: "error", sequence_number: 0, code: "image_error", message: `Invalid ${dataUrl}` },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);
    const { model } = createMastraModel(
      "deepseek-v4-flash-vision",
      { ...env, AGENT_V2_DEEPSEEK_PROTOCOL: "openai-responses" },
      { resolveImageDataUrl: async () => dataUrl },
    );
    const error: unknown = await Promise.resolve(
      model.doStream({
        prompt: [
          {
            role: "user",
            content: [
              {
                type: "file",
                data: { type: "url", url: new URL(imageUrl) },
                mediaType: "image/png",
              },
            ],
          },
        ],
      }),
    ).catch((value: unknown) => value);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(error).toHaveProperty("message", expect.stringContaining("[redacted-image-data]"));
    expect(JSON.stringify(error)).not.toContain("cG5n");
  });

  it.each(["error", "response.failed"])(
    "sanitizes a later HTTP 200 SSE %s frame and preserves successful text",
    async (type) => {
      const errorEvent = {
        type,
        sequence_number: 3,
        code: "image_error",
        message: `Invalid ${dataUrl}`,
      };
      if (type === "response.failed") {
        Object.assign(errorEvent, {
          response: { error: { code: "image_error", message: `Invalid ${dataUrl}` } },
        });
      }
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(failure())
        .mockResolvedValueOnce(
          sseResponse([
            {
              type: "response.created",
              response: { id: "response-1", created_at: 1, model: "deepseek-flash" },
            },
            {
              type: "response.output_item.added",
              output_index: 0,
              item: { type: "message", id: "message-1" },
            },
            {
              type: "response.output_text.delta",
              item_id: "message-1",
              delta: "Visible result unchanged.",
            },
            errorEvent,
          ]),
        );
      vi.stubGlobal("fetch", fetchMock);
      const { model } = createMastraModel(
        "deepseek-v4-flash-vision",
        { ...env, AGENT_V2_DEEPSEEK_PROTOCOL: "openai-responses" },
        { resolveImageDataUrl: async () => dataUrl },
      );
      const result = await model.doStream({
        prompt: [
          {
            role: "user",
            content: [
              {
                type: "file",
                data: { type: "url", url: new URL(imageUrl) },
                mediaType: "image/png",
              },
            ],
          },
        ],
      });
      const reader = result.stream.getReader();
      const chunks = [];
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
      expect(chunks).toContainEqual({
        type: "text-delta",
        id: "message-1",
        delta: "Visible result unchanged.",
      });
      const error = chunks.find((chunk) => chunk.type === "error");
      expect(error?.type).toBe("error");
      if (error?.type !== "error") throw new Error("Expected stream error");
      expect(error.error).toHaveProperty(
        "message",
        expect.stringContaining("[redacted-image-data]"),
      );
      expect(error.error).toHaveProperty("responseHeaders", { "x-ds-trace-id": "stream-trace" });
      expect(JSON.stringify(error.error)).not.toContain("cG5n");
      expect(error.error).not.toHaveProperty("responseBody");
      expect(fetchMock).toHaveBeenCalledTimes(2);
    },
  );

  it.each(["before", "after"] as const)("honors cancellation %s resolution", async (when) => {
    const controller = new AbortController();
    const fetchMock = vi.fn(async () => {
      if (when === "before") controller.abort();
      return failure();
    });
    vi.stubGlobal("fetch", fetchMock);
    const resolveImageDataUrl = vi.fn(async () => {
      controller.abort();
      return dataUrl;
    });
    const config = createMastraModel(
      "deepseek-v4-flash-vision",
      { ...env, AGENT_V2_DEEPSEEK_PROTOCOL: "openai-responses" },
      { resolveImageDataUrl },
    );

    await expect(generate(config, "openai-responses", controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(resolveImageDataUrl).toHaveBeenCalledTimes(when === "before" ? 0 : 1);
  });

  it("handles image URLs serialized by the SDK in a Responses tool output", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(failure())
      .mockResolvedValueOnce(success("openai-responses"));
    vi.stubGlobal("fetch", fetchMock);
    const resolveImageDataUrl = vi.fn(async () => dataUrl);
    const { model } = createMastraModel(
      "deepseek-v4-flash-vision",
      { ...env, AGENT_V2_DEEPSEEK_PROTOCOL: "openai-responses" },
      { resolveImageDataUrl },
    );
    await model.doGenerate({
      prompt: [
        {
          role: "assistant",
          content: [
            { type: "tool-call", toolCallId: "call-1", toolName: "read_canvas", input: {} },
          ],
        },
        {
          role: "tool",
          content: [
            {
              type: "tool-result",
              toolCallId: "call-1",
              toolName: "read_canvas",
              output: {
                type: "content",
                value: [
                  { type: "text", text: `Literal URL: ${imageUrl}` },
                  {
                    type: "file",
                    mediaType: "image/png",
                    data: { type: "url", url: new URL(imageUrl) },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(resolveImageDataUrl).toHaveBeenCalledTimes(1);
    const first = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    const retry = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    const output = first.input.find(
      (item: { type: string }) => item.type === "function_call_output",
    );
    expect(output.output[1]).toEqual({ type: "input_image", image_url: imageUrl });
    output.output[1].image_url = dataUrl;
    expect(retry).toEqual(first);
  });

  it("does not retry when the inline request exceeds 48 MiB", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(failure());
    vi.stubGlobal("fetch", fetchMock);
    const config = createMastraModel(
      "deepseek-v4-flash-vision",
      { ...env, AGENT_V2_DEEPSEEK_PROTOCOL: "openai-responses" },
      { resolveImageDataUrl: async () => `data:image/png;base64,${"A".repeat(48 * 1024 * 1024)}` },
    );
    await expect(generate(config, "openai-responses")).rejects.toMatchObject({ statusCode: 400 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(modelLogs.warn).toHaveBeenCalledWith(
      expect.objectContaining({ stage: "image_recovery", reason: "request_size_limit" }),
      "Agent remote image recovery failed",
    );
  });
});

describe("remote image request boundary", () => {
  it("preserves successful stream chunk identity and sanitizes source stream rejection", async () => {
    const text = { type: "text-delta" as const, id: "text-1", delta: "Visible result unchanged." };
    let reads = 0;
    const model = wrapLanguageModel({
      model: {
        specificationVersion: "v4",
        provider: "deepseek.responses",
        modelId: "deepseek-flash",
        supportedUrls: {},
        async doGenerate() {
          throw new Error("Unused generate");
        },
        async doStream() {
          return {
            response: { headers: { "x-ds-trace-id": "source-trace" } },
            stream: new ReadableStream(
              {
                pull(controller) {
                  if (reads++ === 0) controller.enqueue(text);
                  else {
                    controller.error(
                      Object.assign(new Error(`Stream failed ${dataUrl}`), {
                        responseBody: dataUrl,
                        cause: { image: dataUrl },
                      }),
                    );
                  }
                },
              },
              { highWaterMark: 0 },
            ),
          };
        },
      },
      middleware: inlineImageErrorMiddleware,
    });
    const { stream } = await model.doStream({ prompt: [] });
    const reader = stream.getReader();
    expect((await reader.read()).value).toBe(text);
    const error: unknown = await reader.read().catch((value: unknown) => value);
    expect(error).toHaveProperty("message", "Stream failed [redacted-image-data]");
    expect(error).toHaveProperty("responseHeaders", { "x-ds-trace-id": "source-trace" });
    expect(error).not.toHaveProperty("responseBody");
    expect(error).not.toHaveProperty("cause");
    expect(JSON.stringify(error)).not.toContain("cG5n");
  });

  it("redacts JSON-escaped data URLs before the SDK can log the error", async () => {
    const response = failure(
      JSON.stringify({ error: { message: `Invalid image ${dataUrl}` } }).replaceAll("/", "\\/"),
      { "x-ds-trace-id": "trace-2", "content-length": "9999", "content-encoding": "gzip" },
    );
    const redacted = await redactInlineImageError(response);
    expect(redacted.status).toBe(400);
    expect(redacted.headers.get("x-ds-trace-id")).toBe("trace-2");
    expect(redacted.headers.has("content-length")).toBe(false);
    expect(redacted.headers.has("content-encoding")).toBe(false);
    expect(await redacted.json()).toEqual({
      error: { message: "Invalid image [redacted-image-data]" },
    });
  });

  it.each(["function_call_output", "custom_tool_call_output"])(
    "replaces structured images in %s without changing text outputs",
    async (type) => {
      const request = {
        input: [
          {
            type,
            call_id: "call-1",
            output: [
              { type: "input_text", text: imageUrl },
              { type: "input_image", image_url: imageUrl },
              { type: "input_image", image_url: otherImageUrl },
            ],
          },
          { type, call_id: "call-2", output: imageUrl },
        ],
      };
      const expected = structuredClone(request);
      const output = expected.input[0]?.output;
      if (!Array.isArray(output)) throw new Error("Expected structured tool output");
      output[1] = { type: "input_image", image_url: dataUrl };
      const retry = await buildRemoteImageRetryBody(
        JSON.stringify(request),
        failureBody,
        async () => dataUrl,
      );
      expect(JSON.parse(retry!)).toEqual(expected);
    },
  );

  it("counts UTF-8 bytes and leaves the source request untouched", async () => {
    const request = JSON.stringify({
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: "婚".repeat(8 * 1024 * 1024) },
            { type: "input_image", image_url: imageUrl },
          ],
        },
      ],
    });
    const resolveImage = vi.fn(async () => `data:image/png;base64,${"A".repeat(25 * 1024 * 1024)}`);
    await expect(buildRemoteImageRetryBody(request, failureBody, resolveImage)).rejects.toThrow(
      "Agent inline image request exceeds 48 MiB",
    );
    expect(request).toContain(imageUrl);
    expect(request).not.toContain("data:image/");
  });

  it("never resolves a URL occurring only in text or tool arguments", async () => {
    const resolveImage = vi.fn(async () => dataUrl);
    const request = JSON.stringify({
      input: [{ role: "user", content: [{ type: "input_text", text: imageUrl }] }],
      tools: [{ image_url: imageUrl, url: imageUrl }],
    });
    expect(await buildRemoteImageRetryBody(request, failureBody, resolveImage)).toBeUndefined();
    expect(resolveImage).not.toHaveBeenCalled();
  });
});
