import { type ProviderSubmissionObservation, parseFalQueueStatus } from "@repo/generation-core";
import { ERROR_CODES } from "@repo/shared";
import type {
  PreparedAttempt,
  ProviderStatusObservation,
  WorkflowTaskRecord,
} from "../../workflow/contracts";

export const FAL_QUEUE_BASE_URL = "https://queue.fal.run";
export const FAL_DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
export const FAL_SUBMIT_TIMEOUT_MS = 60_000;
export const FAL_MAX_RESPONSE_BYTES = 128 * 1024;

export type FalFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
export type FalWebhookUrl = (input: {
  task: WorkflowTaskRecord;
  attempt: PreparedAttempt;
}) => string | Promise<string>;

export type FalHttpClientOptions = {
  apiKey: string;
  fetchImpl?: FalFetch;
  requestTimeoutMs?: number;
  submitTimeoutMs?: number;
  webhookUrl?: FalWebhookUrl;
};

export class FalAdapterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FalAdapterError";
  }
}

export class FalTransportError extends FalAdapterError {
  constructor() {
    super("fal request transport failed");
    this.name = "FalTransportError";
  }
}

export class FalHttpError extends FalAdapterError {
  readonly status: number;

  constructor(status: number) {
    super(`fal provider request failed with HTTP ${status}`);
    this.name = "FalHttpError";
    this.status = status;
  }
}

export class FalResponseTooLargeError extends FalAdapterError {
  constructor() {
    super("fal provider response body is too large");
    this.name = "FalResponseTooLargeError";
  }
}

export class FalProtocolError extends FalAdapterError {
  constructor(message: string) {
    super(message);
    this.name = "FalProtocolError";
  }
}

function assertOptions(options: FalHttpClientOptions): {
  apiKey: string;
  fetchImpl: FalFetch;
  requestTimeoutMs: number;
  submitTimeoutMs: number;
} {
  if (typeof options.apiKey !== "string" || options.apiKey.trim().length === 0) {
    throw new FalAdapterError("fal API key is required");
  }

  const requestTimeoutMs = options.requestTimeoutMs ?? FAL_DEFAULT_REQUEST_TIMEOUT_MS;
  if (!Number.isInteger(requestTimeoutMs) || requestTimeoutMs <= 0) {
    throw new FalAdapterError("fal request timeout must be a positive integer");
  }
  const submitTimeoutMs = options.submitTimeoutMs ?? FAL_SUBMIT_TIMEOUT_MS;
  if (!Number.isInteger(submitTimeoutMs) || submitTimeoutMs <= 0) {
    throw new FalAdapterError("fal submit timeout must be a positive integer");
  }

  return {
    apiKey: options.apiKey.trim(),
    fetchImpl: options.fetchImpl ?? globalThis.fetch,
    requestTimeoutMs,
    submitTimeoutMs,
  };
}

export function createFalHttpClient(options: FalHttpClientOptions) {
  const { apiKey, fetchImpl, requestTimeoutMs, submitTimeoutMs } = assertOptions(options);

  return async function request(
    method: "GET" | "POST" | "PUT",
    path: string,
    body?: unknown,
  ): Promise<Response> {
    // fal queue status/result/cancel belong to owner/alias, not the submit subpath.
    // Matches @fal-ai/client queue.status/result/cancel endpoint parsing.
    let queuePath = path;
    if (method !== "POST" && path.includes("/requests/")) {
      const [endpoint, requestSuffix] = path.slice(1).split("/requests/");
      const parts = endpoint.split("/");
      const length = parts[0] === "workflows" || parts[0] === "comfy" ? 3 : 2;
      queuePath = `/${parts.slice(0, length).join("/")}/requests/${requestSuffix}`;
    }
    try {
      return await fetchImpl(`${FAL_QUEUE_BASE_URL}${queuePath}`, {
        method,
        headers: {
          Accept: "application/json",
          Authorization: `Key ${apiKey}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(method === "POST" ? submitTimeoutMs : requestTimeoutMs),
      });
    } catch {
      // Never attach the provider key, request payload, or provider error text.
      // A submit transport failure is deliberately allowed to escape to the
      // Workflow, which records it as an ambiguous submission.
      throw new FalTransportError();
    }
  };
}

async function readBoundedText(response: Response): Promise<string> {
  const contentLength = response.headers.get("content-length");
  if (contentLength !== null) {
    const parsedLength = Number(contentLength);
    if (Number.isFinite(parsedLength) && parsedLength > FAL_MAX_RESPONSE_BYTES) {
      throw new FalResponseTooLargeError();
    }
  }

  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;

      totalBytes += next.value.byteLength;
      if (totalBytes > FAL_MAX_RESPONSE_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new FalResponseTooLargeError();
      }
      chunks.push(next.value);
    }
  } catch (error) {
    if (error instanceof FalAdapterError) throw error;
    throw new FalTransportError();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function readFalJsonResponse(response: Response): Promise<unknown> {
  const text = await readBoundedText(response);
  if (text.trim().length === 0) {
    throw new FalProtocolError("fal provider response body was empty");
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new FalProtocolError("fal provider response body was not valid JSON");
  }
}

export async function falSubmissionPath(
  endpoint: string,
  input: { task: WorkflowTaskRecord; attempt: PreparedAttempt },
  webhookUrl?: FalWebhookUrl,
): Promise<string> {
  const webhook = await webhookUrl?.(input);
  return `/${endpoint}${webhook ? `?${new URLSearchParams({ fal_webhook: webhook })}` : ""}`;
}

export async function readFalSubmissionFailure(
  response: Response,
): Promise<ProviderSubmissionObservation> {
  // An intermediary failure does not prove that fal rejected the POST.
  if (response.status === 408 || response.status < 400 || response.status >= 500) {
    return { kind: "ambiguous", reason: response.status === 408 ? "timeout" : "transport_error" };
  }
  const failure = await readFalContentPolicyFailure(response);
  return {
    kind: "rejected",
    retryable: response.status === 425 || response.status === 429,
    ...failure,
  };
}

const CONTENT_POLICY_FAILURE = {
  errorCode: ERROR_CODES.PROVIDER_CONTENT_POLICY,
  errorMessage: "errors.provider.contentPolicy",
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isContentPolicyDetail(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (value.type === "content_policy_violation") return true;
  if (typeof value.url === "string" && value.url.includes("content_policy_violation")) return true;

  const message = typeof value.msg === "string" ? value.msg : value.message;
  if (typeof message !== "string") return false;
  const normalized = message.toLowerCase();
  return normalized.includes("content checker") || normalized.includes("content policy");
}

function contentPolicyFailure(body: unknown): typeof CONTENT_POLICY_FAILURE | undefined {
  if (!isRecord(body)) return undefined;
  const details = Array.isArray(body.detail) ? [...body.detail] : [{ msg: body.detail }];
  details.push({ type: body.error_type, msg: body.error });
  return details.some(isContentPolicyDetail) ? CONTENT_POLICY_FAILURE : undefined;
}

export async function readFalContentPolicyFailure(
  response: Response,
): Promise<typeof CONTENT_POLICY_FAILURE | undefined> {
  try {
    const body = await readFalJsonResponse(response);
    return contentPolicyFailure(body);
  } catch {
    // Non-JSON and oversized provider errors stay generic and never expose raw response text.
    return undefined;
  }
}

const GENERATION_FAILURE = {
  errorCode: "provider_generation_failed",
  errorMessage: "fal provider could not complete generation",
} as const;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** Only an authenticated terminal queue status is authoritative about execution failure. */
export function readFalCompletedFailure(
  body: unknown,
): Extract<ProviderStatusObservation, { kind: "failed" }> | undefined {
  if (!isRecord(body) || body.status !== "COMPLETED") return undefined;
  if ([body.error, body.error_type].some((value) => value != null && typeof value !== "string")) {
    throw new FalProtocolError("fal provider returned invalid completion error metadata");
  }
  if (!isNonEmptyString(body.error) && !isNonEmptyString(body.error_type)) return undefined;
  return { kind: "failed", ...(contentPolicyFailure(body) ?? GENERATION_FAILURE) };
}

export async function readFalQueueResult(
  request: ReturnType<typeof createFalHttpClient>,
  resultPath: string,
): Promise<
  Exclude<ProviderStatusObservation, { kind: "succeeded" }> | { kind: "completed"; body: unknown }
> {
  const statusResponse = await request("GET", `${resultPath}/status?logs=0`);
  if (!statusResponse.ok) {
    const failure =
      statusResponse.status < 500 ? await readFalContentPolicyFailure(statusResponse) : undefined;
    if (failure) return { kind: "failed", ...failure };
    throw new FalHttpError(statusResponse.status);
  }
  const statusBody = await readFalJsonResponse(statusResponse);
  const failure = readFalCompletedFailure(statusBody);
  if (failure) return failure;
  let queueStatus: ReturnType<typeof parseFalQueueStatus>;
  try {
    queueStatus = parseFalQueueStatus(statusBody);
  } catch {
    throw new FalProtocolError("fal provider returned an invalid queue status");
  }
  if (queueStatus !== "completed") return { kind: "pending" };

  const response = await request("GET", resultPath);
  if (!response.ok) {
    if (response.status >= 400 && response.status < 500) {
      const body = await readFalJsonResponse(response);
      const policy = contentPolicyFailure(body);
      if (policy) return { kind: "failed", ...policy };
      if (
        response.status === 422 &&
        isRecord(body) &&
        (isNonEmptyString(body.error) ||
          isNonEmptyString(body.error_type) ||
          isNonEmptyString(body.detail) ||
          (Array.isArray(body.detail) &&
            body.detail.some(
              (detail) =>
                isRecord(detail) &&
                (isNonEmptyString(detail.type) ||
                  isNonEmptyString(detail.msg) ||
                  isNonEmptyString(detail.message)),
            )))
      ) {
        return { kind: "failed", ...GENERATION_FAILURE };
      }
    }
    throw new FalHttpError(response.status);
  }
  return { kind: "completed", body: await readFalJsonResponse(response) };
}
