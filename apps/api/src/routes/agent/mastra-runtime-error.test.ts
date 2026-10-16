import { describe, expect, it } from "vitest";
import { buildAgentRuntimeFailure } from "./mastra-runtime-error";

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
        ".messages[10].image[0]: Failed to download image from https://img.berryon.art/projects/project-id/reference.png",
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
      retryable: true,
      userMessage: expect.stringContaining("任务仍会继续"),
      logError: {
        name: "AI_APICallError",
        statusCode: 400,
        providerTraceId: "trace-1",
      },
    });
    expect(JSON.stringify(failure)).not.toContain("secret prompt");
    expect(failure.message).toContain("https://img.berryon.art/[redacted]");
    expect(failure.message).not.toContain("project-id");
  });
});
