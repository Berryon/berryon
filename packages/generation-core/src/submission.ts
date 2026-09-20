export type ProviderSubmissionObservation =
  | { kind: "accepted"; providerRequestId: string }
  | { kind: "rejected"; retryable: boolean; errorCode?: string; errorMessage?: string }
  | { kind: "ambiguous"; reason: "timeout" | "transport_error" | "runtime_crash" };

export type ProviderLookupResult =
  | { kind: "found"; providerRequestId: string }
  | { kind: "not_found" }
  | { kind: "unavailable" }
  | { kind: "unsupported" };

export type ProviderSubmissionDecision =
  | { kind: "accepted"; providerRequestId: string }
  | { kind: "reconcile_existing"; providerRequestId: string }
  | { kind: "retry_same_submission_key"; reason: "ambiguous" | "retryable_rejection" }
  | { kind: "retry_new_attempt"; reason: "explicit_rejection" }
  | {
      kind: "await_reconciliation";
      reason:
        | "provider_lookup_unavailable"
        | "provider_lookup_unsupported"
        | "provider_request_not_found";
    }
  | {
      kind: "fail_permanent";
      reason: "provider_rejection";
      errorCode?: string;
      errorMessage?: string;
    };

export function decideProviderSubmission(input: {
  supportsIdempotencyKey: boolean;
  observation: ProviderSubmissionObservation;
  lookup?: ProviderLookupResult;
}): ProviderSubmissionDecision {
  if (input.observation.kind === "accepted") {
    return {
      kind: "accepted",
      providerRequestId: input.observation.providerRequestId,
    };
  }

  if (input.observation.kind === "rejected") {
    if (!input.observation.retryable) {
      return {
        kind: "fail_permanent",
        reason: "provider_rejection",
        ...(input.observation.errorCode ? { errorCode: input.observation.errorCode } : {}),
        ...(input.observation.errorMessage ? { errorMessage: input.observation.errorMessage } : {}),
      };
    }

    return input.supportsIdempotencyKey
      ? { kind: "retry_same_submission_key", reason: "retryable_rejection" }
      : { kind: "retry_new_attempt", reason: "explicit_rejection" };
  }

  if (input.lookup?.kind === "found") {
    return {
      kind: "reconcile_existing",
      providerRequestId: input.lookup.providerRequestId,
    };
  }

  if (input.supportsIdempotencyKey) {
    return { kind: "retry_same_submission_key", reason: "ambiguous" };
  }

  if (input.lookup?.kind === "unsupported") {
    return { kind: "await_reconciliation", reason: "provider_lookup_unsupported" };
  }

  if (input.lookup?.kind === "not_found") {
    return { kind: "await_reconciliation", reason: "provider_request_not_found" };
  }

  return { kind: "await_reconciliation", reason: "provider_lookup_unavailable" };
}
