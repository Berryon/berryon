import { describe, expect, it } from "vitest";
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

  it("maps only an APIMart safety refusal with the observed message", () => {
    const message = "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。";
    expect(getProviderTaskFailure(new ApimartApiError(message), { retryable: false })).toEqual({
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    });
    expect(getProviderTaskFailure(new Error(message), { retryable: false })).toEqual({
      errorCode: "PROVIDER_EXECUTION_FAILED",
      errorMessage: message,
    });
    expect(getProviderTaskFailure(new ApimartApiError("quota"), { retryable: false })).toEqual({
      errorCode: "PROVIDER_EXECUTION_FAILED",
      errorMessage: "quota",
    });
    expect(getProviderTaskFailure(new ApimartTimeoutError(message), { retryable: false })).toEqual({
      errorCode: "TIMEOUT",
      errorMessage: message,
    });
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
