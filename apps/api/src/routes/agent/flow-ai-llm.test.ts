import { type FlowTextGenerateRequest, MAX_UPLOAD_SIZE } from "@repo/shared";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../../env";
import { setDesktopCloudSession } from "../../lib/desktop-cloud-session";
import * as r2 from "../../lib/r2";
import {
  createDefaultFlowAiExecutor,
  FlowLlmAuthError,
  resolveFlowLlmTransport,
  resolveFlowVisionImageUrl,
} from "./flow-ai-llm";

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

const remoteUrl = "https://cdn.berryon.ai/assets/image.png";
const localUrl = "http://localhost:8080/media/assets/local.webp";

describe("resolveFlowVisionImageUrl", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("leaves public URLs untouched without reading storage", async () => {
    const read = vi.spyOn(r2, "readR2Bytes");
    await expect(resolveFlowVisionImageUrl(remoteUrl)).resolves.toBe(remoteUrl);
    expect(read).not.toHaveBeenCalled();
  });

  it("reads the self-host key and inlines a resized JPEG", async () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    vi.stubEnv("S3_PUBLIC_URL", "http://localhost:8080/media");
    const bytes = await sharp({
      create: { width: 2048, height: 128, channels: 3, background: "red" },
    })
      .webp()
      .toBuffer();
    const read = vi.spyOn(r2, "readR2Bytes").mockResolvedValue(bytes);
    const dataUrl = await resolveFlowVisionImageUrl(localUrl);
    expect(read).toHaveBeenCalledWith("assets/local.webp", MAX_UPLOAD_SIZE);
    const [prefix, data] = dataUrl.split(",");
    expect(prefix).toBe("data:image/jpeg;base64");
    expect(await sharp(Buffer.from(data, "base64")).metadata()).toMatchObject({
      format: "jpeg",
      width: 1536,
      height: 96,
    });
  });
});

const input: FlowTextGenerateRequest = {
  projectId: "project",
  mode: "generate",
  instruction: "Write a caption",
  upstreamTexts: ["Outdoor portrait"],
  upstreamImages: [remoteUrl],
};
const contextText =
  "Upstream connected node text:\n[Upstream 1]\nOutdoor portrait\n\nUser instruction:\nWrite a caption";
const result = { text: "At the park" };
const openai = {
  openaiApiKey: "test",
  openaiBaseUrl: "https://custom.example.com/v1",
  openaiModel: "custom",
};
const deepseek = { deepseekApiKey: "test" };
const anthropic = { anthropicApiKey: "test" };
const toolName = "emit_flow_text";
const visionRule = "Inspect their visual content";
const metadataRule = "Do not claim to have seen or heard media.";

function chatResponse() {
  return Response.json({
    choices: [
      {
        finish_reason: "tool_calls",
        message: {
          tool_calls: [
            { type: "function", function: { name: toolName, arguments: JSON.stringify(result) } },
          ],
        },
      },
    ],
  });
}

function responsesStream(truncated = false) {
  const status = truncated ? "incomplete" : "completed";
  const event = {
    type: `response.${status}`,
    response: {
      status,
      incomplete_details: truncated ? { reason: "max_output_tokens" } : null,
      output: [
        {
          type: "function_call",
          call_id: "call",
          name: toolName,
          arguments: JSON.stringify(result),
        },
      ],
    },
  };
  return streamEvent(event);
}

function streamEvent(event: unknown) {
  return new Response(`data: ${JSON.stringify(event)}\n\n`, {
    headers: { "Content-Type": "text/event-stream" },
  });
}

function providerError(status: number, headers?: Record<string, string>) {
  return Response.json({ error: { message: "Unsupported image_url" } }, { status, headers });
}

describe("Flow text provider requests", () => {
  const send = vi.fn<typeof fetch>();
  const executor = createDefaultFlowAiExecutor();
  const body = (index = 0) => JSON.parse(String(send.mock.calls[index][1]?.body));

  beforeEach(() => {
    send.mockReset();
    vi.stubGlobal("fetch", send);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("uses the Cloud streaming tool protocol instead of saved keys", async () => {
    vi.stubEnv("DESKTOP_MODE", "true");
    setDesktopCloudSession({
      apiOrigin: "https://cloud.test",
      token: "session",
      accountId: "a",
      aiSource: "cloud",
      appVersion: "1",
    });
    try {
      send.mockResolvedValueOnce(
        streamEvent({
          id: "chunk",
          created: 1,
          model: "berryon-agent",
          object: "chat.completion.chunk",
          choices: [
            {
              index: 0,
              finish_reason: "tool_calls",
              delta: {
                role: "assistant",
                tool_calls: [
                  {
                    index: 0,
                    type: "function",
                    id: "call",
                    function: { name: toolName, arguments: JSON.stringify(result) },
                  },
                ],
              },
            },
          ],
        }),
      );
      await expect(executor.generateText(input, openai)).resolves.toEqual(result);
      expect(send.mock.calls[0][0]).toBe(
        "https://cloud.test/api/_cloud/desktop/llm/v1/chat/completions",
      );
      expect(body()).toMatchObject({ model: "berryon-agent", stream: true });
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      setDesktopCloudSession(null);
      vi.unstubAllEnvs();
    }
  });

  it("attaches Anthropic base64 and URL blocks in order after the text", async () => {
    const withLocal = createDefaultFlowAiExecutor({
      resolveImageUrl: async (url) => (url === localUrl ? "data:image/png;base64,AA==" : url),
    });
    send.mockResolvedValueOnce(
      Response.json({
        stop_reason: "tool_use",
        content: [{ type: "tool_use", name: toolName, input: result }],
      }),
    );
    await expect(
      withLocal.generateText({ ...input, upstreamImages: [localUrl, remoteUrl] }, anthropic),
    ).resolves.toEqual(result);
    expect(body().system).toContain(visionRule);
    expect(body().system).not.toContain(metadataRule);
    expect(body().messages).toEqual([
      {
        role: "user",
        content: [
          { type: "text", text: contextText },
          { type: "image", source: { type: "base64", media_type: "image/png", data: "AA==" } },
          { type: "image", source: { type: "url", url: remoteUrl } },
        ],
      },
    ]);
  });

  it("uses OpenAI image_url blocks with a required function call", async () => {
    send.mockResolvedValueOnce(chatResponse());
    await expect(executor.generateText(input, openai)).resolves.toEqual(result);
    expect(body()).toMatchObject({
      model: "custom",
      messages: [
        { role: "system", content: expect.stringContaining(visionRule) },
        {
          role: "user",
          content: [
            { type: "text", text: contextText },
            { type: "image_url", image_url: { url: remoteUrl } },
          ],
        },
      ],
      tool_choice: { type: "function", function: { name: toolName } },
    });
  });

  it("uses the DeepSeek Responses adapter with deepseek-flash and parses its tool call", async () => {
    send.mockResolvedValueOnce(responsesStream());
    await expect(executor.generateText(input, deepseek)).resolves.toEqual(result);
    expect(String(send.mock.calls[0][0])).toBe("https://api.deepseek.com/responses");
    expect(body()).toMatchObject({
      model: "deepseek-flash",
      instructions: expect.stringContaining(visionRule),
      stream: true,
      max_output_tokens: 4096,
      tool_choice: { type: "function", name: toolName },
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: contextText },
            { type: "input_image", image_url: remoteUrl, detail: "auto" },
          ],
        },
      ],
    });
  });

  it("rejects truncated DeepSeek tool output even when it contains valid JSON", async () => {
    send.mockResolvedValueOnce(responsesStream(true));
    await expect(executor.generateText(input, deepseek)).rejects.toThrow("truncated");
    expect(send).toHaveBeenCalledOnce();
  });

  it("falls back when DeepSeek reports unsupported images inside a successful HTTP stream", async () => {
    send
      .mockResolvedValueOnce(
        streamEvent({
          type: "response.failed",
          response: { error: { message: "Image input is not supported" } },
        }),
      )
      .mockResolvedValueOnce(chatResponse());
    await expect(executor.generateText(input, deepseek)).resolves.toEqual(result);
    expect(send).toHaveBeenCalledTimes(2);
    expect(body(1).model).toBe("deepseek-chat");
    expect(body(1).messages[0].content).toContain(metadataRule);
  });

  it("stops if the text-only retry also fails", async () => {
    send.mockResolvedValueOnce(providerError(400)).mockResolvedValueOnce(providerError(422));
    await expect(executor.generateText(input, openai)).rejects.toMatchObject({ status: 422 });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it.each([
    { credentials: openai, status: 400, model: "custom" },
    { credentials: openai, status: 422, model: "custom" },
    { credentials: deepseek, status: 404, model: "deepseek-chat" },
  ])(
    "retries $model once as text after a $status vision rejection",
    async ({ credentials, status, model }) => {
      send.mockResolvedValueOnce(providerError(status)).mockResolvedValueOnce(chatResponse());
      await expect(executor.generateText(input, credentials)).resolves.toEqual(result);
      expect(send).toHaveBeenCalledTimes(2);
      expect(String(send.mock.calls[1][0])).toMatch(/\/chat\/completions$/);
      expect(body(1).model).toBe(model);
      expect(body(1).messages).toEqual([
        { role: "system", content: expect.stringContaining(metadataRule) },
        { role: "user", content: contextText },
      ]);
      expect(body(1).messages[0].content).not.toContain(visionRule);
    },
  );

  it.each([
    { credentials: openai, status: 401 },
    { credentials: deepseek, status: 403 },
    { credentials: anthropic, status: 401 },
  ])(
    "propagates authentication errors without a fallback ($status)",
    async ({ credentials, status }) => {
      send.mockResolvedValueOnce(providerError(status));
      await expect(executor.generateText(input, credentials)).rejects.toBeInstanceOf(
        FlowLlmAuthError,
      );
      expect(send).toHaveBeenCalledOnce();
    },
  );

  it("propagates DeepSeek 402/429 errors without falling back to blind text-only generation", async () => {
    send.mockResolvedValueOnce(providerError(402));
    await expect(executor.generateText(input, deepseek)).rejects.toMatchObject({ status: 402 });
    expect(send).toHaveBeenCalledOnce();

    send.mockReset();
    send.mockResolvedValue(providerError(429, { "retry-after-ms": "0" }));
    await expect(executor.generateText(input, deepseek)).rejects.toMatchObject({ status: 429 });
    expect(send.mock.calls.every(([url]) => String(url).endsWith("/responses"))).toBe(true);
  });

  it("keeps text-only calls on Chat Completions without resolving images", async () => {
    const resolveImageUrl = vi.fn();
    send.mockResolvedValueOnce(chatResponse());
    await createDefaultFlowAiExecutor({ resolveImageUrl }).generateText(
      { ...input, upstreamImages: [] },
      deepseek,
    );
    expect(resolveImageUrl).not.toHaveBeenCalled();
    expect(body().model).toBe("deepseek-chat");
    expect(body().messages).toEqual([
      { role: "system", content: expect.stringContaining(metadataRule) },
      { role: "user", content: contextText },
    ]);
  });
});
