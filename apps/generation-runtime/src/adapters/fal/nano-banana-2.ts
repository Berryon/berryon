import {
  buildNanoBanana2Submission,
  FAL_NANO_BANANA_2_ENDPOINT,
  type NanoBanana2Request,
  parseFalImageResult,
  parseFalSubmissionResponse,
} from "@repo/generation-core";
import type { PreparedAttempt, ProviderPort, WorkflowTaskRecord } from "../../workflow/contracts";
import {
  createFalHttpClient,
  type FalHttpClientOptions,
  FalProtocolError,
  falSubmissionPath,
  readFalJsonResponse,
  readFalQueueResult,
  readFalSubmissionFailure,
} from "./http";

const SUPPORTED_PROVIDER = "fal";
const SUPPORTED_PROVIDER_MODEL = "nano-banana-2";
const SUPPORTED_OPERATION = "generate";

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredRequestString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`nano-banana request ${field} is invalid`);
  }
  return value;
}

function extractNanoBananaRequest(requestPayload: unknown): NanoBanana2Request {
  if (!isRecord(requestPayload)) {
    throw new Error("nano-banana request payload is invalid");
  }

  let payload = requestPayload;
  if ("operation" in requestPayload) {
    if (requestPayload.operation !== SUPPORTED_OPERATION || !isRecord(requestPayload.payload)) {
      throw new Error("fal nano-banana adapter only accepts generate payloads");
    }
    payload = requestPayload.payload;
  }

  if ("model" in payload && payload.model !== SUPPORTED_PROVIDER_MODEL) {
    throw new Error("fal nano-banana adapter received an unsupported model payload");
  }

  const request: NanoBanana2Request = {
    prompt: requiredRequestString(payload.prompt, "prompt"),
    aspectRatio: requiredRequestString(payload.aspectRatio, "aspectRatio"),
    imageSize: requiredRequestString(payload.imageSize, "imageSize"),
    numberOfImages: payload.numberOfImages as number,
  };

  if (
    !Number.isInteger(request.numberOfImages) ||
    request.numberOfImages < 1 ||
    request.numberOfImages > 4
  ) {
    throw new Error("nano-banana request numberOfImages is invalid");
  }

  if ("referenceImages" in payload) {
    if (
      !Array.isArray(payload.referenceImages) ||
      payload.referenceImages.some(
        (reference) => typeof reference !== "string" || reference.trim().length === 0,
      )
    ) {
      throw new Error("nano-banana request referenceImages is invalid");
    }
    request.referenceImages = payload.referenceImages as string[];
  }

  return request;
}

function assertSupportedTask(task: WorkflowTaskRecord, attempt: PreparedAttempt): void {
  if (
    task.provider !== SUPPORTED_PROVIDER ||
    task.providerModel !== SUPPORTED_PROVIDER_MODEL ||
    attempt.providerEndpoint !== FAL_NANO_BANANA_2_ENDPOINT
  ) {
    throw new Error("fal nano-banana-2 adapter does not support this task");
  }
}

function providerRequestId(attempt: PreparedAttempt): string {
  if (typeof attempt.providerRequestId !== "string" || attempt.providerRequestId.length === 0) {
    throw new Error("fal provider request id is missing");
  }
  return encodeURIComponent(attempt.providerRequestId);
}

function requestPathForResult(attempt: PreparedAttempt): string {
  return `/${FAL_NANO_BANANA_2_ENDPOINT}/requests/${providerRequestId(attempt)}`;
}

function requestPathForCancel(attempt: PreparedAttempt): string {
  return `/${FAL_NANO_BANANA_2_ENDPOINT}/requests/${providerRequestId(attempt)}/cancel`;
}

export function createFalNanoBanana2ProviderAdapter(options: FalHttpClientOptions): ProviderPort {
  const request = createFalHttpClient(options);

  return {
    supportsIdempotencyKey: false,

    async submit({ task, attempt }) {
      assertSupportedTask(task, attempt);
      const submission = buildNanoBanana2Submission(extractNanoBananaRequest(task.requestPayload));
      const path = await falSubmissionPath(
        FAL_NANO_BANANA_2_ENDPOINT,
        { task, attempt },
        options.webhookUrl,
      );
      const response = await request("POST", path, submission.input);
      if (!response.ok) return readFalSubmissionFailure(response);

      const parsed = parseFalSubmissionResponse(await readFalJsonResponse(response));
      return { kind: "accepted", providerRequestId: parsed.providerRequestId };
    },

    async lookup() {
      return { kind: "unsupported" };
    },

    async status({ task, attempt }) {
      assertSupportedTask(task, attempt);
      const result = await readFalQueueResult(request, requestPathForResult(attempt));
      if (result.kind !== "completed") return result;

      try {
        const images = parseFalImageResult({ data: result.body });
        return {
          kind: "succeeded",
          outputs: images.map(({ sourceUrl, index }) => ({
            sourceUrl,
            mediaType: "image" as const,
            index,
          })),
        };
      } catch {
        throw new FalProtocolError("fal provider returned an invalid image result");
      }
    },

    async cancel({ task, attempt }) {
      assertSupportedTask(task, attempt);
      const response = await request("PUT", requestPathForCancel(attempt));
      return response.ok ? "cancelled" : "unknown";
    },
  };
}
