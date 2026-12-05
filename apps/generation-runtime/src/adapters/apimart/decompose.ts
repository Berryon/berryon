import type { DecomposeProcessingMode, LayerMetadata } from "@repo/shared";
import type {
  PreparedAttempt,
  ProviderOutput,
  ProviderPort,
  ProviderStatusObservation,
  WorkflowTaskRecord,
} from "../../workflow/contracts";
import { readCompiledSubmission } from "../execution-spec";
import {
  APIMART_SUBMIT_TIMEOUT_MS,
  apimartSubmissionFailure,
  readApimartText,
  requestApimart,
  withApimartWebhook,
} from "./http";
import {
  APIMART_DEFAULT_BASE_URL,
  APIMART_DEFAULT_REQUEST_TIMEOUT_MS,
  APIMART_IMAGE_GENERATIONS_ENDPOINT,
  APIMART_MAX_RESPONSE_BYTES,
  ApimartImagesAdapterError,
  type ApimartImagesProviderOptions,
} from "./images";

export const SEEDREAM_LAYERIZE_PROVIDER_MODEL = "seedream-5-pro";
export const SEEDREAM_LAYERIZE_API_MODEL = "seedream-5-0-pro";

type RecordValue = Record<string, unknown>;

type LayerizeRequest = {
  imageUrl: string;
  mode: DecomposeProcessingMode;
};

type ParsedLayer = {
  sourceUrl: string;
  zIndex: number;
  boundingBox: RecordValue | null;
  name?: string;
  description?: string;
};

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ApimartImagesAdapterError(`${field} must be a non-empty string`);
  }
  return value;
}

function safeHttpUrl(value: unknown, field: string): string {
  const url = requiredString(value, field);
  try {
    const parsed = new URL(url);
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      parsed.username ||
      parsed.password
    ) {
      throw new Error("unsafe");
    }
  } catch {
    throw new ApimartImagesAdapterError(`${field} must be a safe HTTP(S) URL`);
  }
  return url;
}

function parseMode(value: unknown): DecomposeProcessingMode {
  if (value === undefined) return "fast";
  if (value !== "fast" && value !== "quality") {
    throw new ApimartImagesAdapterError("Seedream layerize mode must be fast or quality");
  }
  return value;
}

function extractRequest(task: WorkflowTaskRecord, attempt?: PreparedAttempt): LayerizeRequest {
  if (
    task.provider !== "apimart" ||
    task.providerModel !== SEEDREAM_LAYERIZE_PROVIDER_MODEL ||
    (attempt && attempt.providerEndpoint !== APIMART_IMAGE_GENERATIONS_ENDPOINT)
  ) {
    throw new ApimartImagesAdapterError("APIMart Seedream layerize adapter does not support task");
  }
  if (!isRecord(task.requestPayload) || task.requestPayload.operation !== "decompose") {
    throw new ApimartImagesAdapterError("APIMart Seedream layerize requires decompose operation");
  }
  const payload = task.requestPayload.payload;
  if (!isRecord(payload)) {
    throw new ApimartImagesAdapterError("APIMart Seedream layerize payload is invalid");
  }
  return {
    imageUrl: safeHttpUrl(payload.imageUrl, "imageUrl"),
    mode: parseMode(payload.mode),
  };
}

export function buildApimartSeedreamLayerizeSubmission(
  task: WorkflowTaskRecord,
  attempt?: PreparedAttempt,
) {
  const spec = readCompiledSubmission(task, "apimart-decompose", attempt);
  if (spec) return spec;
  const request = extractRequest(task, attempt);
  return {
    endpoint: APIMART_IMAGE_GENERATIONS_ENDPOINT,
    input: {
      model: SEEDREAM_LAYERIZE_API_MODEL,
      image_urls: [request.imageUrl],
      layer_decomposition: true,
      size: request.mode === "quality" ? "2K" : "1K",
      output_format: "jpeg",
      nsfw_check: true,
    },
  };
}

function finiteNumber(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ApimartImagesAdapterError(`${field} must be finite`);
  }
  return value;
}

function normalizedBbox(value: unknown): LayerMetadata["bbox"] {
  if (!Array.isArray(value) || value.length !== 4) {
    throw new ApimartImagesAdapterError("Seedream subject bounding_box.normalized is invalid");
  }
  const [left, top, right, bottom] = value.map((entry) =>
    finiteNumber(entry, "bounding_box.normalized"),
  );
  const clamp = (entry: number) => Math.max(0, Math.min(1, entry / 1000));
  const x = clamp(left);
  const y = clamp(top);
  const rightEdge = clamp(right);
  const bottomEdge = clamp(bottom);
  if (rightEdge <= x || bottomEdge <= y) {
    throw new ApimartImagesAdapterError("Seedream subject bounding_box.normalized is empty");
  }
  return { x, y, w: rightEdge - x, h: bottomEdge - y };
}

function optionalText(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") {
    throw new ApimartImagesAdapterError(`${field} is invalid`);
  }
  return value;
}

function parseLayers(task: RecordValue, mode: DecomposeProcessingMode): ProviderOutput[] {
  const result = isRecord(task.result) ? task.result : null;
  const images = result && Array.isArray(result.images) ? result.images : null;
  const image = images?.[0];
  if (!isRecord(image) || !Array.isArray(image.url) || !Array.isArray(image.layers)) {
    throw new ApimartImagesAdapterError("APIMart Seedream layerize result is missing layers");
  }
  if (image.url.length !== image.layers.length || image.url.length === 0) {
    throw new ApimartImagesAdapterError("APIMart Seedream layer arrays are not aligned");
  }

  const urls = image.url;
  const layerValues = image.layers;
  const layers = layerValues
    .map((value, index): ParsedLayer => {
      if (!isRecord(value)) {
        throw new ApimartImagesAdapterError("APIMart Seedream layer metadata is invalid");
      }
      const zIndex = finiteNumber(value.z_index, "z_index");
      if (!Number.isInteger(zIndex) || zIndex < 0) {
        throw new ApimartImagesAdapterError("APIMart Seedream z_index is invalid");
      }
      const boundingBox =
        value.bounding_box === undefined || value.bounding_box === null
          ? null
          : isRecord(value.bounding_box)
            ? value.bounding_box
            : (() => {
                throw new ApimartImagesAdapterError("APIMart Seedream bounding_box is invalid");
              })();
      const name = optionalText(value.name, "name");
      const description = optionalText(value.description, "description");
      return {
        sourceUrl: safeHttpUrl(urls[index], `result.images[0].url[${index}]`),
        zIndex,
        boundingBox,
        ...(name ? { name } : {}),
        ...(description ? { description } : {}),
      };
    })
    .sort((left, right) => left.zIndex - right.zIndex);

  return layers.map((layer, index) => ({
    sourceUrl: layer.sourceUrl,
    mediaType: "image" as const,
    index,
    layerMetadata: {
      layerType: index === 0 ? "background" : "subject",
      layerIndex: index,
      decompositionStrategy: "seedream-layerize",
      processingMode: mode,
      bbox:
        index === 0 ? { x: 0, y: 0, w: 1, h: 1 } : normalizedBbox(layer.boundingBox?.normalized),
      ...(layer.name ? { name: layer.name } : {}),
      ...(layer.description ? { description: layer.description } : {}),
    } satisfies LayerMetadata,
  }));
}

export function parseApimartSeedreamLayerizeTaskStatus(
  value: unknown,
  mode: DecomposeProcessingMode,
): ProviderStatusObservation {
  if (!isRecord(value) || !isRecord(value.data)) {
    return {
      kind: "failed",
      errorCode: "provider_status_invalid",
      errorMessage: "APIMart layerize task status response was invalid",
    };
  }
  const task = value.data;
  const status = typeof task.status === "string" ? task.status.toLowerCase() : "";
  if (status === "completed") {
    try {
      return { kind: "succeeded", outputs: parseLayers(task, mode) };
    } catch {
      return {
        kind: "failed",
        errorCode: "provider_result_invalid",
        errorMessage: "APIMart returned an invalid layerize result",
      };
    }
  }
  if (status === "failed" || status === "cancelled") {
    const message =
      isRecord(task.error) && typeof task.error.message === "string"
        ? task.error.message.slice(0, 500)
        : `APIMart layerize task ${status}`;
    return { kind: "failed", errorCode: `provider_${status}`, errorMessage: message };
  }
  if (["pending", "processing", "submitted", "queued", "in_progress"].includes(status)) {
    return { kind: "pending" };
  }
  return {
    kind: "failed",
    errorCode: "provider_status_unknown",
    errorMessage: status
      ? `APIMart layerize task returned unknown status: ${status}`
      : "APIMart layerize task status was missing",
  };
}

function normalizeBaseUrl(value: string): string {
  const baseUrl = value.replace(/\/+$/, "");
  if (!/^https?:\/\/[^/]+(?:\/.*)?$/i.test(baseUrl)) {
    throw new ApimartImagesAdapterError("APIMart base URL must be HTTP(S)");
  }
  return baseUrl;
}

async function readJson(response: Response, operation: string): Promise<unknown> {
  const text = await readApimartText(response, operation);
  if (text.length > APIMART_MAX_RESPONSE_BYTES) {
    throw new ApimartImagesAdapterError(`APIMart ${operation} response body is too large`);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApimartImagesAdapterError(`APIMart ${operation} response was not valid JSON`);
  }
}

export function createApimartSeedreamLayerizeProviderAdapter(
  options: ApimartImagesProviderOptions,
): ProviderPort {
  const apiKey = requiredString(options.apiKey, "APIMart API key");
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? APIMART_DEFAULT_BASE_URL);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const timeoutMs = options.requestTimeoutMs ?? APIMART_DEFAULT_REQUEST_TIMEOUT_MS;
  const submitTimeoutMs = options.submitTimeoutMs ?? APIMART_SUBMIT_TIMEOUT_MS;

  async function request(operation: string, url: string, init: RequestInit) {
    return requestApimart(
      fetchImpl,
      url,
      {
        ...init,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${apiKey}`,
          ...(init.body ? { "Content-Type": "application/json" } : {}),
        },
      },
      operation,
      init.method === "POST" ? submitTimeoutMs : timeoutMs,
    );
  }

  return {
    supportsIdempotencyKey: false,
    async submit({ task, attempt }) {
      const submission = buildApimartSeedreamLayerizeSubmission(task, attempt);
      const body = await withApimartWebhook(
        submission.input,
        { task, attempt },
        options.webhookUrl,
      );
      const response = await request("layerize submission", `${baseUrl}/${submission.endpoint}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (!response.ok) return apimartSubmissionFailure(response.status);
      const json = await readJson(response, "layerize submission");
      if (
        isRecord(json) &&
        typeof json.code === "number" &&
        (json.code < 200 || json.code >= 300)
      ) {
        return apimartSubmissionFailure(json.code, "API");
      }
      if (!isRecord(json) || !Array.isArray(json.data) || !isRecord(json.data[0])) {
        throw new ApimartImagesAdapterError("APIMart layerize submission omitted task data");
      }
      const taskId = requiredString(json.data[0].task_id, "APIMart layerize task_id");
      return { kind: "accepted", providerRequestId: taskId };
    },
    async lookup({ task, attempt }) {
      buildApimartSeedreamLayerizeSubmission(task, attempt);
      return { kind: "unsupported" };
    },
    async status({ task, attempt }) {
      const spec = readCompiledSubmission(task, "apimart-decompose", attempt);
      const tagged = task.requestPayload as { payload?: { mode?: unknown } };
      const mode = spec ? parseMode(tagged.payload?.mode) : extractRequest(task, attempt).mode;
      const taskId = encodeURIComponent(
        requiredString(attempt.providerRequestId, "APIMart layerize task id"),
      );
      const response = await request(
        "layerize status",
        `${baseUrl}/v1/tasks/${taskId}?language=zh`,
        { method: "GET" },
      );
      if (!response.ok) {
        throw new ApimartImagesAdapterError(
          `APIMart layerize status failed with HTTP ${response.status}`,
        );
      }
      return parseApimartSeedreamLayerizeTaskStatus(
        await readJson(response, "layerize status"),
        mode,
      );
    },
    async cancel({ task, attempt }) {
      buildApimartSeedreamLayerizeSubmission(task, attempt);
      return "not_supported";
    },
  };
}
