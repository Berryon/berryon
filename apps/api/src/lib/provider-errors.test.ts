import { describe, expect, it } from "vitest";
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
