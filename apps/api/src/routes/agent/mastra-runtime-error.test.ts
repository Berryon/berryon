import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildAgentRuntimeFailure,
  emptyResponseMessage,
  resumeFailureMessage,
} from "./mastra-runtime-error";

describe("Mastra runtime failure classification", () => {
  it("redacts inline image bytes echoed by a provider error", () => {
    const failure = buildAgentRuntimeFailure({
      error: new Error("Invalid image data:image/png;base64,c2VjcmV0aW1hZ2U= at input[0]"),
      timedOut: false,
      timeoutMs: 120_000,
      userMessage: "Inspect this reference",
      submittedGenerationTask: false,
    });
    expect(failure.message).toContain("[redacted-image-data]");
    expect(JSON.stringify(failure)).not.toContain("c2VjcmV0aW1hZ2U");
    expect(JSON.stringify(failure)).not.toContain("data:image/");
  });

  it("keeps provider request bodies out of logs and reports a submitted task truthfully", () => {
    const error = Object.assign(
      new Error(
        ".messages[10].image[0]: Failed to download image from https://img.berryon.ai/projects/project-id/reference.png",
      ),
      {
        name: "AI_APICallError",
        statusCode: 400,
        requestBodyValues: { system: "secret prompt" },
        responseHeaders: { "x-ds-trace-id": "trace-1" },
      },
    );

    const failure = buildAgentRuntimeFailure({
      error,
      timedOut: false,
      timeoutMs: 120_000,
      userMessage: "继续生成一张图片",
      submittedGenerationTask: true,
    });

    expect(failure).toMatchObject({
      code: "REMOTE_IMAGE_FETCH_FAILED",
      retryable: false,
      userMessage: expect.stringContaining("任务仍会继续"),
      logError: {
        name: "AI_APICallError",
        statusCode: 400,
        providerTraceId: "trace-1",
      },
    });
    expect(JSON.stringify(failure)).not.toContain("secret prompt");
    expect(failure.message).toContain("https://img.berryon.ai/[redacted]");
    expect(failure.message).not.toContain("project-id");
  });

  it("writes stop messages in the resolved language, not the language of the request text", () => {
    const chinese = { tag: "zh", name: "Chinese", source: "explicit" as const };
    const english = { tag: "en", name: "English", source: "explicit" as const };
    expect(emptyResponseMessage(chinese)).toContain("请重试");
    expect(emptyResponseMessage(english)).toContain("Please try again");
    for (const reason of [
      "project_unavailable",
      "pins_unavailable",
      "question_not_saved",
    ] as const) {
      expect(resumeFailureMessage(reason, chinese)).toMatch(/\p{Script=Han}/u);
      expect(resumeFailureMessage(reason, english)).not.toMatch(/\p{Script=Han}/u);
    }
    expect(resumeFailureMessage("question_not_saved", "做一张海报")).toContain("请重新发送");
  });
});

describe("a personal key the provider does not accept", () => {
  const failure = (statusCode: number, submittedGenerationTask = false) =>
    buildAgentRuntimeFailure({
      error: Object.assign(new Error("Authentication Fails"), { statusCode }),
      timedOut: false,
      timeoutMs: 1,
      userMessage: "做一张海报",
      submittedGenerationTask,
    });
  afterEach(() => vi.unstubAllEnvs());

  it("names the key or the balance in self-host", () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    expect(failure(401)).toMatchObject({
      code: "LLM_KEY_REJECTED",
      userMessage: expect.stringContaining("API 密钥"),
    });
    expect(failure(402)).toMatchObject({
      code: "LLM_BALANCE_EMPTY",
      userMessage: expect.stringContaining("余额不足"),
    });
    expect(failure(401, true).code).toBe("AGENT_RUNTIME_FAILED");
  });

  it("keeps the generic failure on hosted", () => {
    vi.stubEnv("SELF_HOST_MODE", "false");
    expect(failure(401).code).toBe("AGENT_RUNTIME_FAILED");
  });
});
