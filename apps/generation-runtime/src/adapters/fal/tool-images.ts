import { parseFalSubmissionResponse } from "@repo/generation-core";
import type { PreparedAttempt, ProviderPort, WorkflowTaskRecord } from "../../workflow/contracts";
import { readCompiledSubmission } from "../execution-spec";
import { requireDirectImageUrl } from "../input-preparation";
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
const UPSCALE_PROVIDER_MODEL = "fal-ai/seedvr/upscale/image";
export const UPSCALE_ENDPOINT = "fal-ai/seedvr/upscale/image";
const BG_REMOVE_PROVIDER_MODEL = "bria-rmbg-2.0";
export const BG_REMOVE_ENDPOINT = "fal-ai/bria/background/remove";

type RecordValue = Record<string, unknown>;

type ToolRequest =
  | { operation: "upscale"; imageUrl: string; upscaleFactor: "x2" | "x4" }
  | { operation: "bg_remove"; imageUrl: string };

export type FalToolImageSubmission = {
  endpoint: string;
  input: Record<string, unknown>;
};

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeImageUrl(value: unknown, field: string): string {
  return requireDirectImageUrl(value, field);
}

function extractToolRequest(requestPayload: unknown): ToolRequest {
  if (!isRecord(requestPayload) || !isRecord(requestPayload.payload)) {
    throw new Error("fal image tool requires a tagged operation payload");
  }

  const payload = requestPayload.payload;
  const operation = requestPayload.operation;

  if (operation === "upscale") {
    const upscaleFactor = payload.upscaleFactor;
    if (upscaleFactor !== "x2" && upscaleFactor !== "x4" && upscaleFactor !== undefined) {
      throw new Error("fal image tool upscaleFactor must be x2 or x4");
    }

    return {
      operation,
      imageUrl: safeImageUrl(payload.imageData, "upscale imageData"),
      upscaleFactor: upscaleFactor ?? "x2",
    };
  }

  if (operation === "bg_remove") {
    return {
      operation,
      imageUrl: safeImageUrl(payload.imageData, "bg_remove imageData"),
    };
  }

  throw new Error("fal image tool supports only tagged upscale and bg_remove operations");
}

function supportedEndpoint(task: WorkflowTaskRecord, attempt: PreparedAttempt): string {
  const spec = readCompiledSubmission(task, "fal-tool-image", attempt);
  if (spec) return spec.endpoint;
  if (task.provider !== SUPPORTED_PROVIDER) {
    throw new Error("fal image tool adapter does not support this task");
  }

  if (
    task.providerModel === UPSCALE_PROVIDER_MODEL &&
    attempt.providerEndpoint === UPSCALE_ENDPOINT
  ) {
    return UPSCALE_ENDPOINT;
  }

  if (
    task.providerModel === BG_REMOVE_PROVIDER_MODEL &&
    attempt.providerEndpoint === BG_REMOVE_ENDPOINT
  ) {
    return BG_REMOVE_ENDPOINT;
  }

  throw new Error("fal image tool adapter does not support this task");
}

export function buildFalToolImageSubmission(task: WorkflowTaskRecord): FalToolImageSubmission {
  const spec = readCompiledSubmission(task, "fal-tool-image");
  if (spec) return spec;
  if (task.provider !== SUPPORTED_PROVIDER) {
    throw new Error("fal image tool adapter does not support this task");
  }
  const toolRequest = extractToolRequest(task.requestPayload);
  if (
    (toolRequest.operation === "upscale" && task.providerModel !== UPSCALE_PROVIDER_MODEL) ||
    (toolRequest.operation === "bg_remove" && task.providerModel !== BG_REMOVE_PROVIDER_MODEL)
  ) {
    throw new Error("fal image tool request operation does not match the provider model");
  }
  if (toolRequest.operation === "upscale") {
    return {
      endpoint: UPSCALE_ENDPOINT,
      input: {
        image_url: toolRequest.imageUrl,
        upscale_mode: "factor",
        upscale_factor: toolRequest.upscaleFactor === "x4" ? 4 : 2,
        output_format: "png",
      },
    };
  }
  return { endpoint: BG_REMOVE_ENDPOINT, input: { image_url: toolRequest.imageUrl } };
}

function providerRequestId(attempt: PreparedAttempt): string {
  if (typeof attempt.providerRequestId !== "string" || attempt.providerRequestId.length === 0) {
    throw new Error("fal provider request id is missing");
  }
  return encodeURIComponent(attempt.providerRequestId);
}

function requestPath(endpoint: string, attempt: PreparedAttempt, suffix = "") {
  return `/${endpoint}/requests/${providerRequestId(attempt)}${suffix}`;
}

function parseToolImageResult(value: unknown): { sourceUrl: string } {
  if (!isRecord(value) || !isRecord(value.image)) {
    throw new Error("fal tool result image is missing");
  }

  return { sourceUrl: safeImageUrl(value.image.url, "result image.url") };
}

export function createFalToolImagesProviderAdapter(options: FalHttpClientOptions): ProviderPort {
  const request = createFalHttpClient(options);

  return {
    supportsIdempotencyKey: false,

    async submit({ task, attempt }) {
      const expectedEndpoint = supportedEndpoint(task, attempt);
      const submission = buildFalToolImageSubmission(task);
      if (submission.endpoint !== expectedEndpoint) {
        throw new Error("fal image tool request operation does not match the provider model");
      }
      const path = await falSubmissionPath(
        submission.endpoint,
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
      const endpoint = supportedEndpoint(task, attempt);
      const observation = await readFalQueueResult(request, requestPath(endpoint, attempt));
      if (observation.kind !== "completed") return observation;

      try {
        const result = parseToolImageResult(observation.body);
        return {
          kind: "succeeded",
          outputs: [{ sourceUrl: result.sourceUrl, mediaType: "image", index: 0 }],
        };
      } catch {
        throw new FalProtocolError("fal provider returned an invalid image result");
      }
    },

    async cancel({ task, attempt }) {
      const endpoint = supportedEndpoint(task, attempt);
      const response = await request("PUT", requestPath(endpoint, attempt, "/cancel"));
      return response.ok ? "cancelled" : "unknown";
    },
  };
}
