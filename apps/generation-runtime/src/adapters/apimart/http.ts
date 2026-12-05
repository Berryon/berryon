import { ERROR_CODES, isApimartContentPolicyMessage } from "@repo/shared";
import type {
  PreparedAttempt,
  ProviderStatusObservation,
  WorkflowTaskRecord,
} from "../../workflow/contracts";

export const APIMART_SUBMIT_TIMEOUT_MS = 60_000;
export type ApimartWebhookUrl = (input: {
  task: WorkflowTaskRecord;
  attempt: PreparedAttempt;
}) => Promise<string | undefined>;

export class ApimartTransportError extends Error {
  constructor(
    operation: string,
    public readonly reason: "timeout" | "transport_error",
  ) {
    super(`APIMart ${operation} ${reason === "timeout" ? "timed out" : "transport failed"}`);
    this.name = reason === "timeout" ? "ApimartTimeoutError" : "ApimartTransportError";
  }
}

function transportError(error: unknown, operation: string, signal?: AbortSignal) {
  const timedOut =
    signal?.aborted ||
    (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name));
  return new ApimartTransportError(operation, timedOut ? "timeout" : "transport_error");
}

export async function requestApimart(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  operation: string,
  timeoutMs: number,
): Promise<Response> {
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error("APIMart request timeout must be a positive integer");
  }
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal });
  } catch (error) {
    throw transportError(error, operation, signal);
  }
}

export async function readApimartText(response: Response, operation: string): Promise<string> {
  try {
    return await response.text();
  } catch (error) {
    throw transportError(error, operation);
  }
}

export function apimartSubmissionFailure(status: number, source: "HTTP" | "API" = "HTTP") {
  if (status >= 500 || status === 408) {
    return { kind: "ambiguous", reason: "transport_error" } as const;
  }
  return {
    kind: "rejected",
    retryable: status === 425 || status === 429,
    errorCode: "provider_rejected",
    errorMessage: `APIMart rejected submission (${source} ${status})`,
  } as const;
}

export function apimartTaskFailure(message: string): ProviderStatusObservation {
  return isApimartContentPolicyMessage(message)
    ? {
        kind: "failed",
        errorCode: ERROR_CODES.PROVIDER_CONTENT_POLICY,
        errorMessage: "errors.provider.contentPolicy",
      }
    : { kind: "failed", errorCode: "provider_failed", errorMessage: message };
}

export async function withApimartWebhook(
  body: Record<string, unknown>,
  input: { task: WorkflowTaskRecord; attempt: PreparedAttempt },
  webhookUrl?: ApimartWebhookUrl,
): Promise<Record<string, unknown>> {
  // Only the runtime's trusted factory may supply this transport callback.
  const { webhook: _untrustedWebhook, ...providerInput } = body;
  const webhook = await webhookUrl?.(input);
  return webhook ? { ...providerInput, webhook } : providerInput;
}
