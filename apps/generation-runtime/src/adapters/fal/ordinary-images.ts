import {
  buildFalOrdinaryImageSubmission,
  type FalOrdinaryImageRequest,
  parseFalOrdinaryImageResult,
  parseFalOrdinaryImageSubmissionResponse,
} from "@repo/generation-core";
import type { PreparedAttempt, ProviderPort, WorkflowTaskRecord } from "../../workflow/contracts";
import { readCompiledSubmission } from "../execution-spec";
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
const SUPPORTED_OPERATION = "generate";

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractOrdinaryImageRequest(task: WorkflowTaskRecord): FalOrdinaryImageRequest {
  if (!isRecord(task.requestPayload)) {
    throw new Error("fal ordinary image request payload is invalid");
  }

  let payload = task.requestPayload;
  if ("operation" in task.requestPayload) {
    if (
      task.requestPayload.operation !== SUPPORTED_OPERATION ||
      !isRecord(task.requestPayload.payload)
    ) {
      throw new Error("fal ordinary image adapter only accepts generate payloads");
    }
    payload = task.requestPayload.payload;
  }

  if ("model" in payload && payload.model !== task.providerModel) {
    throw new Error("fal ordinary image request model does not match task");
  }

  return {
    model: task.providerModel,
    prompt: payload.prompt as string,
    aspectRatio: payload.aspectRatio as string,
    imageSize: payload.imageSize as string,
    numberOfImages: payload.numberOfImages as number,
    ...(payload.referenceImages !== undefined
      ? { referenceImages: payload.referenceImages as readonly string[] }
      : {}),
    ...(payload.quality !== undefined ? { quality: payload.quality as string } : {}),
    ...(payload.width !== undefined ? { width: payload.width as number } : {}),
    ...(payload.height !== undefined ? { height: payload.height as number } : {}),
    ...(payload.outputFormat !== undefined
      ? { outputFormat: payload.outputFormat as "png" | "gif" }
      : {}),
    ...(payload.frameCount !== undefined ? { frameCount: payload.frameCount as number } : {}),
    ...(payload.frameDurationMs !== undefined
      ? { frameDurationMs: payload.frameDurationMs as number }
      : {}),
  };
}

export function buildFalTaskImageSubmission(task: WorkflowTaskRecord) {
  const spec = readCompiledSubmission(task, "fal-image");
  if (spec) return spec;
  return buildFalOrdinaryImageSubmission(extractOrdinaryImageRequest(task));
}

function prepareSubmission(task: WorkflowTaskRecord, attempt: PreparedAttempt) {
  if (task.provider !== SUPPORTED_PROVIDER) {
    throw new Error("fal ordinary image adapter does not support this provider");
  }

  const submission = buildFalTaskImageSubmission(task);
  if (attempt.providerEndpoint !== submission.endpoint) {
    throw new Error("fal ordinary image adapter received an unsupported endpoint");
  }
  return submission;
}

function providerRequestId(attempt: PreparedAttempt): string {
  if (typeof attempt.providerRequestId !== "string" || attempt.providerRequestId.length === 0) {
    throw new Error("fal provider request id is missing");
  }
  return encodeURIComponent(attempt.providerRequestId);
}

function requestPath(endpoint: string, attempt: PreparedAttempt, suffix = ""): string {
  return `/${endpoint}/requests/${providerRequestId(attempt)}${suffix}`;
}

export function createFalOrdinaryImagesProviderAdapter(
  options: FalHttpClientOptions,
): ProviderPort {
  const request = createFalHttpClient(options);

  return {
    supportsIdempotencyKey: false,

    async submit({ task, attempt }) {
      const submission = prepareSubmission(task, attempt);
      const path = await falSubmissionPath(
        submission.endpoint,
        { task, attempt },
        options.webhookUrl,
      );
      const response = await request("POST", path, submission.input);
      if (!response.ok) return readFalSubmissionFailure(response);

      const parsed = parseFalOrdinaryImageSubmissionResponse(await readFalJsonResponse(response));
      return { kind: "accepted", providerRequestId: parsed.providerRequestId };
    },

    async lookup() {
      return { kind: "unsupported" };
    },

    async status({ task, attempt }) {
      const submission = prepareSubmission(task, attempt);
      const result = await readFalQueueResult(request, requestPath(submission.endpoint, attempt));
      if (result.kind !== "completed") return result;

      try {
        const images = parseFalOrdinaryImageResult(result.body);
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
      const submission = prepareSubmission(task, attempt);
      const response = await request("PUT", requestPath(submission.endpoint, attempt, "/cancel"));
      return response.ok ? "cancelled" : "unknown";
    },
  };
}
