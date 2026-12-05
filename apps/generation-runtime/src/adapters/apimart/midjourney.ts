import type {
  PreparedAttempt,
  ProviderPort,
  ProviderStatusObservation,
  WorkflowTaskRecord,
} from "../../workflow/contracts";
import { readCompiledSubmission } from "../execution-spec";
import {
  APIMART_SUBMIT_TIMEOUT_MS,
  apimartSubmissionFailure,
  apimartTaskFailure,
  readApimartText,
  requestApimart,
  withApimartWebhook,
} from "./http";

export const APIMART_MIDJOURNEY_GENERATIONS_ENDPOINT = "v1/midjourney/generations";
export const APIMART_MIDJOURNEY_DEFAULT_BASE_URL = "https://api.apimart.ai";
export const APIMART_MIDJOURNEY_MAX_RESPONSE_BYTES = 128 * 1024;
export const APIMART_MIDJOURNEY_DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
export const APIMART_MIDJOURNEY_OUTPUT_COUNT = 4;

export const APIMART_MIDJOURNEY_MODEL_CONFIGS = {
  "midjourney-v8.2": { version: "8.2", imageSizes: ["1K", "2K"], supportsHd: true },
  "midjourney-v8.1": { version: "8.1", imageSizes: ["1K", "2K"], supportsHd: true },
  "midjourney-v7": { version: "7", imageSizes: ["1K"], supportsHd: false },
} as const;

type RecordValue = Record<string, unknown>;
type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
type MidjourneyModel = keyof typeof APIMART_MIDJOURNEY_MODEL_CONFIGS;
type MidjourneyVersion = (typeof APIMART_MIDJOURNEY_MODEL_CONFIGS)[MidjourneyModel]["version"];

export type ApimartMidjourneyGenerationBody = {
  prompt: string;
  negative_prompt?: string;
  size: string;
  version: MidjourneyVersion;
  speed: "fast";
  image_urls?: string[];
  iw?: number;
  hd?: true;
  raw?: true;
  stylize?: number;
};

export type ApimartMidjourneyProviderOptions = {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
  requestTimeoutMs?: number;
  submitTimeoutMs?: number;
};

export class ApimartMidjourneyAdapterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApimartMidjourneyAdapterError";
  }
}

const ASPECT_RATIOS = new Set("1:1 3:2 2:3 3:4 4:3 4:5 5:4 9:16 16:9 21:9".split(" "));
const PAYLOAD_KEYS = new Set(
  "projectId prompt negativePrompt aspectRatio imageSize model numberOfImages referenceImages midjourneyOptions stylize quality width height moodboardId".split(
    " ",
  ),
);

const OPTION_KEYS = new Set(["hd", "raw", "referenceStrength", "stylize"]);

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ApimartMidjourneyAdapterError(`${field} must be a non-empty string`);
  }
  return value;
}

function assertAllowedKeys(value: RecordValue, allowed: ReadonlySet<string>, label: string): void {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key))
      throw new ApimartMidjourneyAdapterError(`unsupported ${label} field: ${key}`);
  }
}

function normalizeBaseUrl(value: string): string {
  const baseUrl = value.trim().replace(/\/+$/, "");
  try {
    const url = new URL(baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("protocol");
    if (url.username || url.password) throw new Error("credentials");
  } catch {
    throw new ApimartMidjourneyAdapterError("APIMart base URL must be an HTTP(S) URL");
  }
  return baseUrl;
}

function safeHttpUrl(value: unknown, field: string): string {
  const candidate = requiredString(value, field).trim();
  try {
    const url = new URL(candidate);
    if (
      !url.hostname ||
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      url.username ||
      url.password
    ) {
      throw new Error("unsafe URL");
    }
  } catch {
    throw new ApimartMidjourneyAdapterError(`${field} must be a safe HTTP(S) URL`);
  }
  return candidate;
}

function getModel(value: unknown): MidjourneyModel {
  const model = requiredString(value, "providerModel") as MidjourneyModel;
  if (!APIMART_MIDJOURNEY_MODEL_CONFIGS[model]) {
    throw new ApimartMidjourneyAdapterError(`unsupported APIMart Midjourney model: ${model}`);
  }
  return model;
}

function readNumber(
  value: unknown,
  field: string,
  min: number,
  max: number,
  integer = false,
): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    value > max ||
    (integer && !Number.isInteger(value))
  ) {
    throw new ApimartMidjourneyAdapterError(
      `${field} must be${integer ? " an integer" : ""} between ${min} and ${max}`,
    );
  }
  return value;
}

function readBoolean(value: unknown, field: string, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") {
    throw new ApimartMidjourneyAdapterError(`${field} must be a boolean`);
  }
  return value;
}

function readOptions(payload: RecordValue): {
  hd: boolean;
  raw: boolean;
  referenceStrength: number;
  stylize?: number;
} {
  const value = payload.midjourneyOptions;
  if (value !== undefined && !isRecord(value)) {
    throw new ApimartMidjourneyAdapterError("midjourneyOptions must be an object");
  }
  const options = value ?? {};
  assertAllowedKeys(options, OPTION_KEYS, "midjourneyOptions");
  const nestedStylize =
    options.stylize === undefined
      ? undefined
      : readNumber(options.stylize, "midjourneyOptions.stylize", 0, 1000, true);
  const directStylize =
    payload.stylize === undefined
      ? undefined
      : readNumber(payload.stylize, "stylize", 0, 1000, true);
  if (
    nestedStylize !== undefined &&
    directStylize !== undefined &&
    nestedStylize !== directStylize
  ) {
    throw new ApimartMidjourneyAdapterError("stylize values must agree");
  }
  return {
    hd: readBoolean(options.hd, "midjourneyOptions.hd", false),
    raw: readBoolean(options.raw, "midjourneyOptions.raw", false),
    referenceStrength:
      options.referenceStrength === undefined
        ? 1
        : readNumber(options.referenceStrength, "midjourneyOptions.referenceStrength", 0, 3),
    ...(nestedStylize !== undefined || directStylize !== undefined
      ? { stylize: nestedStylize ?? directStylize }
      : {}),
  };
}

function readPayload(task: WorkflowTaskRecord): {
  model: MidjourneyModel;
  body: ApimartMidjourneyGenerationBody;
} {
  if (!isRecord(task.requestPayload)) {
    throw new ApimartMidjourneyAdapterError("APIMart Midjourney request payload must be an object");
  }
  const tagged = task.requestPayload;
  let payload = tagged;
  if ("operation" in tagged) {
    assertAllowedKeys(
      tagged,
      new Set(["operation", "inputPreparation", "metadata", "payload"]),
      "operation envelope",
    );
    if (tagged.inputPreparation !== undefined && tagged.inputPreparation !== "media-v1") {
      throw new ApimartMidjourneyAdapterError("unsupported APIMart input preparation");
    }
    if (tagged.operation !== "generate" || !isRecord(tagged.payload)) {
      throw new ApimartMidjourneyAdapterError("APIMart Midjourney adapter only accepts generate");
    }
    if (tagged.metadata !== undefined && !isRecord(tagged.metadata)) {
      throw new ApimartMidjourneyAdapterError("operation metadata must be an object");
    }
    payload = tagged.payload;
  }
  assertAllowedKeys(payload, PAYLOAD_KEYS, "APIMart Midjourney payload");
  if (
    payload.quality !== undefined ||
    payload.width !== undefined ||
    payload.height !== undefined
  ) {
    throw new ApimartMidjourneyAdapterError(
      "APIMart Midjourney does not support quality or custom dimensions",
    );
  }

  const model = getModel(task.providerModel);
  if (payload.model !== undefined && payload.model !== task.providerModel) {
    throw new ApimartMidjourneyAdapterError("payload model does not match task providerModel");
  }
  const config = APIMART_MIDJOURNEY_MODEL_CONFIGS[model];
  const prompt = requiredString(payload.prompt, "prompt");
  const negativePrompt =
    payload.negativePrompt === undefined
      ? undefined
      : requiredString(payload.negativePrompt, "negativePrompt");
  const aspectRatio =
    payload.aspectRatio === undefined ? "1:1" : requiredString(payload.aspectRatio, "aspectRatio");
  if (!ASPECT_RATIOS.has(aspectRatio)) {
    throw new ApimartMidjourneyAdapterError(
      `unsupported APIMart Midjourney aspect ratio: ${aspectRatio}`,
    );
  }
  const imageSize =
    payload.imageSize === undefined ? "1K" : requiredString(payload.imageSize, "imageSize");
  if (!(config.imageSizes as readonly string[]).includes(imageSize)) {
    throw new ApimartMidjourneyAdapterError(
      `unsupported APIMart Midjourney image size: ${imageSize}`,
    );
  }
  const numberOfImages =
    payload.numberOfImages === undefined ? APIMART_MIDJOURNEY_OUTPUT_COUNT : payload.numberOfImages;
  if (numberOfImages !== APIMART_MIDJOURNEY_OUTPUT_COUNT) {
    throw new ApimartMidjourneyAdapterError("Midjourney has a fixed four-output contract");
  }

  const references = payload.referenceImages;
  let imageUrls: string[] | undefined;
  if (references !== undefined) {
    if (!Array.isArray(references) || references.length > 14) {
      throw new ApimartMidjourneyAdapterError("referenceImages must contain at most 14 URLs");
    }
    imageUrls = references.map((reference, index) =>
      safeHttpUrl(reference, `referenceImages[${index}]`),
    );
  }

  const options = readOptions(payload);
  if (options.referenceStrength !== 1 && !imageUrls?.length) {
    throw new ApimartMidjourneyAdapterError("referenceStrength requires referenceImages");
  }
  if (!config.supportsHd && options.hd) {
    throw new ApimartMidjourneyAdapterError(`${model} does not support HD`);
  }
  if (config.supportsHd && options.hd !== (imageSize === "2K")) {
    throw new ApimartMidjourneyAdapterError("Midjourney HD must match the 2K image size");
  }

  const body: ApimartMidjourneyGenerationBody = {
    prompt,
    size: aspectRatio,
    version: config.version,
    speed: "fast",
    ...(negativePrompt === undefined ? {} : { negative_prompt: negativePrompt }),
    ...(imageUrls?.length ? { image_urls: imageUrls, iw: options.referenceStrength } : {}),
    ...(options.hd ? { hd: true } : {}),
    ...(options.raw ? { raw: true } : {}),
    ...(options.stylize === undefined ? {} : { stylize: options.stylize }),
  };
  return { model, body };
}

function assertSupportedTask(task: WorkflowTaskRecord, attempt: PreparedAttempt): void {
  if (readCompiledSubmission(task, "apimart-midjourney", attempt)) return;
  if (
    task.provider !== "apimart" ||
    attempt.providerEndpoint !== APIMART_MIDJOURNEY_GENERATIONS_ENDPOINT
  ) {
    throw new ApimartMidjourneyAdapterError(
      "APIMart Midjourney adapter does not support this task",
    );
  }
}

export function buildApimartMidjourneySubmission(task: WorkflowTaskRecord): {
  endpoint: string;
  input: ApimartMidjourneyGenerationBody | Record<string, unknown>;
} {
  const spec = readCompiledSubmission(task, "apimart-midjourney");
  if (spec) return spec;
  if (task.provider !== "apimart") {
    throw new ApimartMidjourneyAdapterError(
      "APIMart Midjourney adapter does not support this provider",
    );
  }
  return {
    endpoint: APIMART_MIDJOURNEY_GENERATIONS_ENDPOINT,
    input: readPayload(task).body,
  };
}

function failed(errorCode: string, errorMessage: string): ProviderStatusObservation {
  return { kind: "failed", errorCode, errorMessage };
}

function parseCompletedOutputs(task: RecordValue): ProviderStatusObservation {
  const images =
    isRecord(task.result) && Array.isArray(task.result.images) ? task.result.images : undefined;
  if (!images?.length)
    return failed("provider_result_invalid", "APIMart Midjourney result did not contain images");
  try {
    const urls = images.flatMap((image, imageIndex) => {
      if (!isRecord(image)) throw new Error("image");
      const values = Array.isArray(image.url) ? image.url : [image.url];
      if (!values.length) throw new Error("empty image");
      return values.map((value, urlIndex) =>
        safeHttpUrl(value, `result.images[${imageIndex}].url[${urlIndex}]`),
      );
    });
    if (urls.length !== APIMART_MIDJOURNEY_OUTPUT_COUNT || new Set(urls).size !== urls.length) {
      return failed(
        "provider_result_invalid",
        "APIMart Midjourney must return four independent image URLs; grid slicing is unsupported",
      );
    }
    return {
      kind: "succeeded",
      outputs: urls.map((sourceUrl, index) => ({ sourceUrl, mediaType: "image" as const, index })),
    };
  } catch {
    return failed(
      "provider_result_invalid",
      "APIMart Midjourney returned an invalid image URL result",
    );
  }
}

export function parseApimartMidjourneyTaskStatus(value: unknown): ProviderStatusObservation {
  if (!isRecord(value) || !isRecord(value.data)) {
    return failed("provider_status_invalid", "APIMart task status response was invalid");
  }
  const task = value.data;
  const status = typeof task.status === "string" ? task.status.trim().toLowerCase() : "";
  if (status === "completed") return parseCompletedOutputs(task);
  if (status === "failed") {
    const error = isRecord(task.error) ? task.error : undefined;
    const message =
      typeof error?.message === "string" && error.message.trim()
        ? error.message.trim().slice(0, 500)
        : "APIMart Midjourney task failed";
    return apimartTaskFailure(message);
  }
  if (status === "cancelled")
    return failed("provider_cancelled", "APIMart Midjourney task was cancelled");
  if (["pending", "processing", "submitted", "queued", "in_progress"].includes(status)) {
    return { kind: "pending" };
  }
  return failed(
    "provider_status_unknown",
    status
      ? `APIMart Midjourney task returned unknown status: ${status}`
      : "APIMart task status was missing",
  );
}

async function readJson(response: Response, operation: string): Promise<unknown> {
  const text = await readApimartText(response, operation);
  if (text.length > APIMART_MIDJOURNEY_MAX_RESPONSE_BYTES) {
    throw new ApimartMidjourneyAdapterError(`APIMart ${operation} response body is too large`);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApimartMidjourneyAdapterError(`APIMart ${operation} response was not valid JSON`);
  }
}

export function createApimartMidjourneyProviderAdapter(
  options: ApimartMidjourneyProviderOptions,
): ProviderPort {
  const apiKey = requiredString(options.apiKey, "APIMart API key").trim();
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? APIMART_MIDJOURNEY_DEFAULT_BASE_URL);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const requestTimeoutMs =
    options.requestTimeoutMs ?? APIMART_MIDJOURNEY_DEFAULT_REQUEST_TIMEOUT_MS;
  const submitTimeoutMs = options.submitTimeoutMs ?? APIMART_SUBMIT_TIMEOUT_MS;
  if (!Number.isInteger(requestTimeoutMs) || requestTimeoutMs <= 0) {
    throw new ApimartMidjourneyAdapterError("APIMart request timeout must be a positive integer");
  }

  async function request(
    operation: string,
    url: string,
    method: "GET" | "POST",
    body?: string,
  ): Promise<Response> {
    return requestApimart(
      fetchImpl,
      url,
      {
        method,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${apiKey}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body }),
      },
      operation,
      method === "POST" ? submitTimeoutMs : requestTimeoutMs,
    );
  }

  return {
    supportsIdempotencyKey: false,
    async submit({ task, attempt }) {
      assertSupportedTask(task, attempt);
      const submission = buildApimartMidjourneySubmission(task);
      const response = await request(
        "submission",
        `${baseUrl}/${submission.endpoint}`,
        "POST",
        JSON.stringify(await withApimartWebhook(submission.input, { task, attempt })),
      );
      if (!response.ok) return apimartSubmissionFailure(response.status);
      const json = await readJson(response, "submission");
      const code =
        isRecord(json) && isRecord(json.error) && typeof json.error.code === "number"
          ? json.error.code
          : isRecord(json) && typeof json.code === "number"
            ? json.code
            : undefined;
      if (code !== undefined && (code < 200 || code >= 300)) {
        return apimartSubmissionFailure(code, "API");
      }
      if (!isRecord(json) || !Array.isArray(json.data) || !isRecord(json.data[0])) {
        throw new ApimartMidjourneyAdapterError(
          "APIMart submission response did not include task data",
        );
      }
      return {
        kind: "accepted",
        providerRequestId: requiredString(json.data[0].task_id, "APIMart task_id"),
      };
    },
    async lookup({ task, attempt }) {
      assertSupportedTask(task, attempt);
      buildApimartMidjourneySubmission(task);
      return { kind: "unsupported" };
    },
    async status({ task, attempt }) {
      assertSupportedTask(task, attempt);
      buildApimartMidjourneySubmission(task);
      const providerRequestId = encodeURIComponent(
        requiredString(attempt.providerRequestId, "APIMart task id"),
      );
      const response = await request(
        "task status",
        `${baseUrl}/v1/tasks/${providerRequestId}?language=zh`,
        "GET",
      );
      if (!response.ok) {
        throw new ApimartMidjourneyAdapterError(
          `APIMart task status request failed with HTTP ${response.status}`,
        );
      }
      return parseApimartMidjourneyTaskStatus(await readJson(response, "task status"));
    },
    async cancel({ task, attempt }) {
      assertSupportedTask(task, attempt);
      buildApimartMidjourneySubmission(task);
      return "not_supported";
    },
  };
}

export const createApimartMidjourneyProviderPort = createApimartMidjourneyProviderAdapter;
