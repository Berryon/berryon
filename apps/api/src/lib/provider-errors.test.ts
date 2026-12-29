import { afterEach, describe, expect, it, vi } from "vitest";
import { ApimartApiError, ApimartTimeoutError } from "./apimart-provider-http";
import { getProviderTaskFailure } from "./provider-errors";

describe("provider error normalization", () => {
  it("maps fal content policy validation errors to a stable task error", () => {
    const error = new Error("Unprocessable Entity") as Error & {
      status: number;
      body: {
        detail: Array<{
          type: string;
          msg: string;
          url: string;
        }>;
      };
    };
    error.status = 422;
    error.body = {
      detail: [
        {
          type: "content_policy_violation",
          msg: "The content could not be processed because it contained material flagged by a content checker.",
          url: "https://docs.fal.ai/errors#content_policy_violation",
        },
      ],
    };

    expect(getProviderTaskFailure(error, { retryable: false })).toEqual({
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    });
  });

  it("classifies failed APIMart tasks by the structured error reason", () => {
    const message =
      "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。本次未生成图片，但模型提供方仍会对已审核的输入收费，因此本任务只收取输入部分费用，不收输出费用。";
    const taskFailure = (reason: string, text = message) =>
      new ApimartApiError(text, undefined, undefined, "task_failed", undefined, {
        code: "task_failed",
        type: "task_failed",
        reason,
        message: text,
      });

    expect(
      getProviderTaskFailure(taskFailure("content_policy_violation"), { retryable: false }),
    ).toEqual({
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: `APIMart task failed (content_policy_violation): ${message}`,
    });
    expect(
      getProviderTaskFailure(taskFailure("invalid_parameter", "提示词格式错误，请重试"), {
        retryable: false,
      }).errorCode,
    ).toBe("PROVIDER_INVALID_REQUEST");
    expect(
      getProviderTaskFailure(taskFailure("media_unreachable"), { retryable: false }).errorCode,
    ).toBe("INVALID_IMAGE_URL");
    expect(
      getProviderTaskFailure(taskFailure("undocumented_reason", "quota"), { retryable: false }),
    ).toEqual({ errorCode: "PROVIDER_EXECUTION_FAILED", errorMessage: "quota" });
  });

  it("does not classify an APIMart refusal from its message text", () => {
    const refusal = "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。";
    expect(getProviderTaskFailure(new ApimartApiError(refusal), { retryable: false })).toEqual({
      errorCode: "PROVIDER_EXECUTION_FAILED",
      errorMessage: refusal,
    });
    expect(
      getProviderTaskFailure(new ApimartTimeoutError("timed out"), { retryable: false }),
    ).toEqual({ errorCode: "TIMEOUT", errorMessage: "timed out" });
  });

  it("preserves unknown provider error messages for debugging", () => {
    expect(getProviderTaskFailure(new Error("upstream exploded"), { retryable: false })).toEqual({
      errorCode: "PROVIDER_EXECUTION_FAILED",
      errorMessage: "upstream exploded",
    });
  });

  it("keeps max-retry failures distinct from generic provider failures", () => {
    expect(getProviderTaskFailure(new Error("429 rate limit"), { retryable: true })).toEqual({
      errorCode: "PROVIDER_MAX_RETRIES_EXCEEDED",
      errorMessage: "429 rate limit",
    });
  });
});

describe("a personal media key the provider does not accept", () => {
  const code = (status: number, recovery = false) =>
    getProviderTaskFailure(new ApimartApiError("refused", status), { retryable: false, recovery })
      .errorCode;
  afterEach(() => vi.unstubAllEnvs());

  it("names the key or the balance in self-host only", () => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    expect(code(401)).toBe("MEDIA_KEY_REJECTED");
    expect(code(402)).toBe("MEDIA_BALANCE_EMPTY");
    expect(code(401, true)).toBe("PROVIDER_EXECUTION_FAILED");
    vi.stubEnv("SELF_HOST_MODE", "false");
    expect(code(401)).toBe("PROVIDER_EXECUTION_FAILED");
  });
});
