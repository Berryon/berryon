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

  it("maps APIMart safety refusals and structured policy errors to PROVIDER_CONTENT_POLICY", () => {
    const legacyMessage = "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。";
    const billingDisclaimerMessage =
      "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。（上游收取已审核输入费用、本次仅收输入费不收输出费）";

    expect(
      getProviderTaskFailure(new ApimartApiError(legacyMessage), { retryable: false }),
    ).toEqual({
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    });
    expect(
      getProviderTaskFailure(new ApimartApiError(billingDisclaimerMessage), { retryable: false }),
    ).toEqual({
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    });
    expect(
      getProviderTaskFailure(
        new ApimartApiError("Your request failed.", 422, 422, "content_policy_violation"),
        { retryable: false },
      ),
    ).toEqual({
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    });
    expect(getProviderTaskFailure(new Error(legacyMessage), { retryable: false })).toEqual({
      errorCode: "PROVIDER_EXECUTION_FAILED",
      errorMessage: legacyMessage,
    });
    expect(getProviderTaskFailure(new ApimartApiError("quota"), { retryable: false })).toEqual({
      errorCode: "PROVIDER_EXECUTION_FAILED",
      errorMessage: "quota",
    });
    expect(
      getProviderTaskFailure(new ApimartTimeoutError(billingDisclaimerMessage), {
        retryable: false,
      }),
    ).toEqual({
      errorCode: "TIMEOUT",
      errorMessage: billingDisclaimerMessage,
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
