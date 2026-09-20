import { describe, expect, it } from "vitest";
import { decideProviderSubmission } from "./submission";

describe("provider submission decisions", () => {
  it("records an accepted provider request without another submission", () => {
    expect(
      decideProviderSubmission({
        supportsIdempotencyKey: false,
        observation: { kind: "accepted", providerRequestId: "provider-1" },
      }),
    ).toEqual({ kind: "accepted", providerRequestId: "provider-1" });
  });

  it("reconciles an ambiguous call when provider lookup finds the request", () => {
    expect(
      decideProviderSubmission({
        supportsIdempotencyKey: false,
        observation: { kind: "ambiguous", reason: "timeout" },
        lookup: { kind: "found", providerRequestId: "provider-1" },
      }),
    ).toEqual({ kind: "reconcile_existing", providerRequestId: "provider-1" });
  });

  it("reuses the stable submission key when the provider guarantees idempotency", () => {
    expect(
      decideProviderSubmission({
        supportsIdempotencyKey: true,
        observation: { kind: "ambiguous", reason: "transport_error" },
        lookup: { kind: "unavailable" },
      }),
    ).toEqual({ kind: "retry_same_submission_key", reason: "ambiguous" });
  });

  it("does not automatically resubmit an ambiguous non-idempotent call", () => {
    expect(
      decideProviderSubmission({
        supportsIdempotencyKey: false,
        observation: { kind: "ambiguous", reason: "runtime_crash" },
        lookup: { kind: "unsupported" },
      }),
    ).toEqual({ kind: "await_reconciliation", reason: "provider_lookup_unsupported" });

    expect(
      decideProviderSubmission({
        supportsIdempotencyKey: false,
        observation: { kind: "ambiguous", reason: "timeout" },
        lookup: { kind: "not_found" },
      }),
    ).toEqual({ kind: "await_reconciliation", reason: "provider_request_not_found" });
  });

  it("distinguishes an explicit rejection from an unknown remote outcome", () => {
    expect(
      decideProviderSubmission({
        supportsIdempotencyKey: false,
        observation: { kind: "rejected", retryable: true },
      }),
    ).toEqual({ kind: "retry_new_attempt", reason: "explicit_rejection" });
    expect(
      decideProviderSubmission({
        supportsIdempotencyKey: true,
        observation: { kind: "rejected", retryable: true },
      }),
    ).toEqual({ kind: "retry_same_submission_key", reason: "retryable_rejection" });
    expect(
      decideProviderSubmission({
        supportsIdempotencyKey: true,
        observation: { kind: "rejected", retryable: false },
      }),
    ).toEqual({ kind: "fail_permanent", reason: "provider_rejection" });
  });

  it("preserves sanitized permanent rejection details for settlement", () => {
    expect(
      decideProviderSubmission({
        supportsIdempotencyKey: false,
        observation: {
          kind: "rejected",
          retryable: false,
          errorCode: "PROVIDER_CONTENT_POLICY",
          errorMessage: "errors.provider.contentPolicy",
        },
      }),
    ).toEqual({
      kind: "fail_permanent",
      reason: "provider_rejection",
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    });
  });
});
