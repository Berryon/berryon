import {
  buildMagi2ApimartBody,
  MAGI_2_MODEL_ID,
  VIDEO_MODEL_REGISTRY,
  type VideoModel,
} from "@repo/shared";
import type {
  PreparedAttempt,
  ProviderPort,
  ProviderStatusObservation,
  WorkflowTaskRecord,
} from "../../workflow/contracts";
import { readCompiledSubmission } from "../execution-spec";
import {
  APIMART_SUBMIT_TIMEOUT_MS,
  type ApimartWebhookUrl,
  apimartSubmissionFailure,
  apimartTaskFailure,
  readApimartText,
  requestApimart,
  withApimartWebhook,
} from "./http";

export const APIMART_VIDEO_GENERATIONS_ENDPOINT = "v1/videos/generations";
export const APIMART_VIDEO_DEFAULT_BASE_URL = "https://api.apimart.ai";
export const APIMART_VIDEO_MAX_RESPONSE_BYTES = 128 * 1024;
export const APIMART_VIDEO_DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

type RecordValue = Record<string, unknown>;
type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
type VideoOperation = "video_generate" | "video_edit";
type ApimartVideoModel = keyof typeof APIMART_VIDEO_MODEL_CONFIGS;
type ApimartVideoModelConfig = {
  model: string;
  aspectRatioField: "aspect_ratio" | "size";
  aspectRatios: readonly string[];
  resolutions?: readonly string[];
  maxReferences: number;
  startEnd: boolean;
  edit?: boolean;
  autoAspectRatio?: string;
  audioField?: "audio" | "generate_audio";
  defaultResolution?: "480p" | "720p" | "768p" | "1080p" | "2k";
  defaultDuration?: number;
  upperCaseResolution?: boolean;
  requireHttps?: boolean;
  mode?: "pro";
  imageWithRoles?: boolean;
  firstLast?: boolean;
  firstFrameField?: "first_frame_image";
};

const WIDE_RATIOS = ["16:9", "9:16"] as const;
const BASIC_RATIOS = ["16:9", "9:16", "1:1"] as const;
const SEEDANCE_RATIOS = ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"] as const;
const HAPPY_RATIOS = ["16:9", "9:16", "1:1", "4:3", "3:4"] as const;

type ConfigOverrides = Partial<
  Omit<ApimartVideoModelConfig, "model" | "aspectRatioField" | "aspectRatios">
>;
function videoConfig(
  model: string,
  aspectRatioField: "aspect_ratio" | "size",
  aspectRatios: readonly string[],
  overrides: ConfigOverrides = {},
): ApimartVideoModelConfig {
  return { model, aspectRatioField, aspectRatios, maxReferences: 1, startEnd: false, ...overrides };
}

/** This is the APIMart half of the current VIDEO_MODEL_REGISTRY. */
export const APIMART_VIDEO_MODEL_CONFIGS = {
  "veo-3.1-fast-generate-preview": videoConfig(
    "veo3.1-fast-official",
    "aspect_ratio",
    WIDE_RATIOS,
    { defaultResolution: "720p", firstLast: true },
  ),
  "veo-3.1-generate-preview": videoConfig("veo3.1-quality-official", "aspect_ratio", WIDE_RATIOS, {
    defaultResolution: "720p",
    firstLast: true,
  }),
  "kling-v3-pro": videoConfig("kling-v3", "aspect_ratio", BASIC_RATIOS, { mode: "pro" }),
  "seedance-v1.5-pro": videoConfig("doubao-seedance-1-5-pro", "aspect_ratio", BASIC_RATIOS, {
    audioField: "audio",
    defaultResolution: "720p",
    imageWithRoles: true,
  }),
  "seedance-2.0": videoConfig("doubao-seedance-2.0", "size", SEEDANCE_RATIOS, {
    resolutions: ["480p", "720p", "1080p"],
    maxReferences: 9,
    startEnd: true,
    autoAspectRatio: "adaptive",
    audioField: "generate_audio",
    defaultResolution: "720p",
    imageWithRoles: true,
  }),
  "seedance-2.5": videoConfig(
    "seedance-2.5",
    "size",
    SEEDANCE_RATIOS.filter((ratio) => ratio !== "auto"),
    {
      resolutions: ["480p", "720p", "1080p"],
      maxReferences: 0,
      audioField: "generate_audio",
      defaultResolution: "720p",
    },
  ),
  "seedance-2-5-flash": videoConfig("seedance-2-5-flash", "size", SEEDANCE_RATIOS, {
    resolutions: ["480p", "720p"],
    maxReferences: 0,
    autoAspectRatio: "adaptive",
    audioField: "generate_audio",
    defaultResolution: "720p",
  }),
  "seedance-2.0-fast": videoConfig("doubao-seedance-2.0-fast", "size", SEEDANCE_RATIOS, {
    resolutions: ["480p", "720p"],
    maxReferences: 9,
    startEnd: true,
    autoAspectRatio: "adaptive",
    audioField: "generate_audio",
    defaultResolution: "720p",
    imageWithRoles: true,
  }),
  "happy-horse": videoConfig("happyhorse-1.0", "size", HAPPY_RATIOS, {
    resolutions: ["720p", "1080p"],
    maxReferences: 9,
    edit: true,
    defaultResolution: "1080p",
    upperCaseResolution: true,
    firstFrameField: "first_frame_image",
  }),
  "minimax-h3": videoConfig(
    "MiniMax-H3",
    "aspect_ratio",
    ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
    {
      resolutions: ["2k", "768p"],
      maxReferences: 9,
      startEnd: true,
      defaultResolution: "2k",
      upperCaseResolution: true,
      firstLast: true,
    },
  ),
  "grok-imagine-video-1.5": videoConfig(
    "grok-imagine-video-1.5",
    "aspect_ratio",
    ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"],
    {
      resolutions: ["480p", "720p", "1080p"],
      maxReferences: 9,
      defaultResolution: "480p",
      defaultDuration: 8,
      requireHttps: true,
    },
  ),
  "magi-2": videoConfig(
    "magi-2",
    "aspect_ratio",
    ["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
    {
      resolutions: ["1080p"],
      maxReferences: 10,
      startEnd: true,
      audioField: "generate_audio",
      defaultResolution: "1080p",
      defaultDuration: 5,
    },
  ),
} as const satisfies Record<VideoModel, ApimartVideoModelConfig>;
export type ApimartVideoGenerationBody = {
  model: string;
  prompt: string;
  duration: number;
  aspect_ratio?: string;
  size?: string;
  resolution?: string;
  mode?: string;
  audio?: boolean;
  generate_audio?: boolean;
  image_urls?: string[];
  image_with_roles?: Array<{ url: string; role: "first_frame" | "last_frame" }>;
  first_frame_image?: string;
  last_frame_image?: string;
  video_urls?: string[];
  audio_urls?: string[];
  omni_reference_task_type?: "reference";
};
export type ApimartVideoEditBody = {
  model: string;
  prompt: string;
  video_url: string;
  resolution?: string;
  image_urls?: string[];
};
export type ApimartVideosProviderOptions = {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
  fetch?: FetchLike;
  requestTimeoutMs?: number;
  submitTimeoutMs?: number;
  webhookUrl?: ApimartWebhookUrl;
};

export class ApimartVideosAdapterError extends Error {}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function failed(errorCode: string, errorMessage: string): ProviderStatusObservation {
  return { kind: "failed", errorCode, errorMessage };
}
function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0)
    throw new ApimartVideosAdapterError(`${field} must be a non-empty string`);
  return value.trim();
}
function assertAllowedKeys(value: RecordValue, allowed: ReadonlySet<string>, label: string): void {
  for (const key of Object.keys(value))
    if (!allowed.has(key))
      throw new ApimartVideosAdapterError(`unsupported ${label} field: ${key}`);
}
function normalizeBaseUrl(value: string): string {
  const baseUrl = value.replace(/\/+$/, "");
  try {
    const url = new URL(baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("protocol");
  } catch {
    throw new ApimartVideosAdapterError("APIMart base URL must be an HTTP(S) URL");
  }
  return baseUrl;
}
function isAllowedVideoUrlProtocol(protocol: string, httpsOnly: boolean): boolean {
  if (httpsOnly) return protocol === "https:";
  return protocol === "http:" || protocol === "https:";
}
function safeHttpUrl(value: unknown, field: string, httpsOnly = false): string {
  const candidate = requiredString(value, field);
  try {
    const url = new URL(candidate);
    if (!url.hostname || !isAllowedVideoUrlProtocol(url.protocol, httpsOnly))
      throw new Error("url");
  } catch {
    throw new ApimartVideosAdapterError(
      httpsOnly ? `${field} must be an HTTPS URL` : `${field} must be an HTTP(S) URL`,
    );
  }
  return candidate;
}
function safeUrlArray(
  value: unknown,
  field: string,
  max: number,
  httpsOnly = false,
): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > max)
    throw new ApimartVideosAdapterError(`${field} must contain at most ${max} URLs`);
  return value.map((item, index) => safeHttpUrl(item, `${field}[${index}]`, httpsOnly));
}

const PRIVATE_AVATAR_ASSET_PATTERN = /^asset:\/\/asset-[A-Za-z0-9_-]+$/;

/** Server-issued private-avatar refs. Public payloads never carry them. */
function safeAssetReferenceArray(value: unknown, field: string, max: number): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > max)
    throw new ApimartVideosAdapterError(`${field} must contain at most ${max} asset references`);
  return value.map((item, index) => {
    if (typeof item !== "string" || !PRIVATE_AVATAR_ASSET_PATTERN.test(item))
      throw new ApimartVideosAdapterError(`${field}[${index}] must be an asset:// reference`);
    return item;
  });
}
function getModelConfig(
  providerModel: unknown,
  payload: RecordValue,
): [ApimartVideoModel, ApimartVideoModelConfig] {
  const model = requiredString(providerModel, "providerModel") as ApimartVideoModel;
  const config = APIMART_VIDEO_MODEL_CONFIGS[model];
  if (!config) throw new ApimartVideosAdapterError(`unsupported APIMart video model: ${model}`);
  if (payload.model !== undefined && requiredString(payload.model, "model") !== model)
    throw new ApimartVideosAdapterError("APIMart payload model does not match task providerModel");
  return [model, config];
}

function extractOperation(requestPayload: unknown): {
  operation: VideoOperation;
  payload: RecordValue;
} {
  if (!isRecord(requestPayload))
    throw new ApimartVideosAdapterError("APIMart video request payload must be an object");
  if (requestPayload.operation === undefined)
    return {
      operation: "videoUrl" in requestPayload ? "video_edit" : "video_generate",
      payload: requestPayload,
    };
  assertAllowedKeys(
    requestPayload,
    new Set(["operation", "metadata", "payload"]),
    "video envelope",
  );
  const operation = requestPayload.operation;
  if (operation !== "video_generate" && operation !== "video_edit")
    throw new ApimartVideosAdapterError(
      `unsupported APIMart video operation: ${String(operation)}`,
    );
  if (requestPayload.metadata !== undefined && !isRecord(requestPayload.metadata))
    throw new ApimartVideosAdapterError("APIMart video metadata must be an object");
  if (!isRecord(requestPayload.payload))
    throw new ApimartVideosAdapterError("APIMart video envelope payload must be an object");
  return { operation, payload: requestPayload.payload };
}

function readAspectRatio(payload: RecordValue, config: ApimartVideoModelConfig): string {
  const ratio =
    payload.aspectRatio === undefined ? "16:9" : requiredString(payload.aspectRatio, "aspectRatio");
  if (!config.aspectRatios.includes(ratio))
    throw new ApimartVideosAdapterError(`unsupported APIMart video aspect ratio: ${ratio}`);
  return config.autoAspectRatio && ratio === "auto" ? config.autoAspectRatio : ratio;
}
function readResolution(payload: RecordValue, config: ApimartVideoModelConfig): string | undefined {
  const value =
    payload.resolution === undefined
      ? config.defaultResolution
      : requiredString(payload.resolution, "resolution");
  if (value === undefined) return undefined;
  if (config.resolutions && !config.resolutions.includes(value))
    throw new ApimartVideosAdapterError(`unsupported APIMart video resolution: ${value}`);
  return config.upperCaseResolution ? value.toUpperCase() : value;
}
function readDuration(payload: RecordValue, model: ApimartVideoModel): number {
  const durations = VIDEO_MODEL_REGISTRY[model].supportedDurations;
  const min = durations[0];
  const max = durations[durations.length - 1];
  const value =
    payload.duration === undefined
      ? (APIMART_VIDEO_MODEL_CONFIGS[model].defaultDuration ?? 5)
      : payload.duration;
  if (!Number.isInteger(value) || (value as number) < min || (value as number) > max)
    throw new ApimartVideosAdapterError(`duration must be an integer between ${min} and ${max}`);
  return value as number;
}
/**
 * VI05 request-level audio switch. Only models whose APIMart body exposes an
 * audio field accept the payload value; omitting it keeps the historical
 * provider default (audio on). Explicit audio for an audio-less model is a
 * request error rather than a silently dropped field.
 */
function readAudio(payload: RecordValue, config: ApimartVideoModelConfig): boolean | undefined {
  // `generateAudio` is the private-avatar flag; `audio` is the VI05 switch. Both
  // map to the provider audio field, so accept either spelling here.
  const value = payload.generateAudio ?? payload.audio;
  if (value === undefined) return config.audioField ? true : undefined;
  if (typeof value !== "boolean") throw new ApimartVideosAdapterError("audio must be a boolean");
  if (!config.audioField)
    throw new ApimartVideosAdapterError("audio is not supported for this video model");
  return value;
}

const GENERATION_KEYS = new Set(
  "projectId prompt aspectRatio model duration referenceImages referenceVideos referenceAudios referenceVideoSeconds referenceAudioSeconds referenceAssets videoInputMode generateAudio audio startImage endImage resolution moodboardId".split(
    " ",
  ),
);
const EDIT_KEYS = new Set(
  "projectId prompt videoUrl inputDuration inputWidth inputHeight referenceImages resolution model".split(
    " ",
  ),
);

function readStringList(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) return undefined;
  return value;
}
function readNumberList(value: unknown): number[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== "number")) return undefined;
  return value;
}
function readMagi2Payload(payload: RecordValue) {
  return {
    prompt: typeof payload.prompt === "string" ? payload.prompt : undefined,
    duration: typeof payload.duration === "number" ? payload.duration : undefined,
    aspectRatio: typeof payload.aspectRatio === "string" ? payload.aspectRatio : undefined,
    resolution: typeof payload.resolution === "string" ? payload.resolution : undefined,
    videoInputMode: typeof payload.videoInputMode === "string" ? payload.videoInputMode : undefined,
    generateAudio: typeof payload.generateAudio === "boolean" ? payload.generateAudio : undefined,
    audio: typeof payload.audio === "boolean" ? payload.audio : undefined,
    referenceImages: readStringList(payload.referenceImages),
    referenceVideos: readStringList(payload.referenceVideos),
    referenceAudios: readStringList(payload.referenceAudios),
    referenceVideoSeconds: readNumberList(payload.referenceVideoSeconds),
    referenceAudioSeconds: readNumberList(payload.referenceAudioSeconds),
    startImage: typeof payload.startImage === "string" ? payload.startImage : undefined,
    endImage: typeof payload.endImage === "string" ? payload.endImage : undefined,
  };
}
function buildGenerationBody(
  payload: RecordValue,
  model: ApimartVideoModel,
  config: ApimartVideoModelConfig,
): ApimartVideoGenerationBody {
  assertAllowedKeys(payload, GENERATION_KEYS, "APIMart video generation payload");
  if (model === MAGI_2_MODEL_ID) return buildMagi2ApimartBody(readMagi2Payload(payload));
  const prompt = requiredString(payload.prompt, "prompt");
  const audio = readAudio(payload, config);
  const httpsOnly = config.requireHttps === true;
  const start =
    payload.startImage === undefined
      ? undefined
      : safeHttpUrl(payload.startImage, "startImage", httpsOnly);
  const end =
    payload.endImage === undefined
      ? undefined
      : safeHttpUrl(payload.endImage, "endImage", httpsOnly);
  const references = safeUrlArray(
    payload.referenceImages,
    "referenceImages",
    config.maxReferences,
    httpsOnly,
  );
  const assetReferences = safeAssetReferenceArray(
    payload.referenceAssets,
    "referenceAssets",
    config.maxReferences,
  );
  const inputMode =
    payload.videoInputMode === undefined
      ? undefined
      : requiredString(payload.videoInputMode, "videoInputMode");
  if (inputMode !== undefined && !["first-frame", "start-end", "reference"].includes(inputMode))
    throw new ApimartVideosAdapterError(`unsupported videoInputMode: ${inputMode}`);
  const startEnd = inputMode === "start-end" || end !== undefined;
  if (startEnd && !config.startEnd)
    throw new ApimartVideosAdapterError(`APIMart model ${model} does not support start/end frames`);
  if (startEnd && (!start || !end))
    throw new ApimartVideosAdapterError("start/end frame generation requires both images");
  if ((start || end) && (references?.length || assetReferences?.length))
    throw new ApimartVideosAdapterError("video frames cannot be combined with reference images");
  if (references?.length && assetReferences?.length)
    throw new ApimartVideosAdapterError(
      "referenceImages cannot be combined with private-avatar references",
    );
  const body: ApimartVideoGenerationBody = {
    model: config.model,
    prompt,
    duration: readDuration(payload, model),
  };
  body[config.aspectRatioField] = readAspectRatio(payload, config);
  const resolution = readResolution(payload, config);
  if (resolution) body.resolution = resolution;
  if (config.mode) body.mode = config.mode;
  if (config.audioField) body[config.audioField] = audio ?? true;
  if (start) {
    if (config.firstLast) {
      body.first_frame_image = start;
      if (end) body.last_frame_image = end;
    } else if (config.imageWithRoles && end)
      body.image_with_roles = [
        { url: start, role: "first_frame" },
        { url: end, role: "last_frame" },
      ];
    else if (config.firstFrameField) body[config.firstFrameField] = start;
    else body.image_urls = end ? [start, end] : [start];
  } else if (references?.length) body.image_urls = references;
  else if (assetReferences?.length) body.image_urls = assetReferences;
  return body;
}

function buildEditBody(
  payload: RecordValue,
  model: ApimartVideoModel,
  config: ApimartVideoModelConfig,
): ApimartVideoEditBody {
  assertAllowedKeys(payload, EDIT_KEYS, "APIMart video edit payload");
  if (!config.edit)
    throw new ApimartVideosAdapterError(`APIMart model ${model} does not support video edit`);
  const references = safeUrlArray(payload.referenceImages, "referenceImages", 5);
  const body: ApimartVideoEditBody = {
    model: config.model,
    prompt: requiredString(payload.prompt, "prompt"),
    video_url: safeHttpUrl(payload.videoUrl, "videoUrl"),
  };
  const resolution = readResolution(payload, config);
  if (resolution) body.resolution = resolution;
  if (references?.length) body.image_urls = references;
  return body;
}

function prepareTask(
  task: WorkflowTaskRecord,
  attempt: PreparedAttempt,
): ApimartVideoGenerationBody | ApimartVideoEditBody | Record<string, unknown> {
  const spec = readCompiledSubmission(task, "apimart-video", attempt);
  if (spec) return spec.input;
  if (
    task.provider !== "apimart" ||
    attempt.providerEndpoint !== APIMART_VIDEO_GENERATIONS_ENDPOINT
  )
    throw new ApimartVideosAdapterError(
      "APIMart video adapter does not support this provider or endpoint",
    );
  const extracted = extractOperation(task.requestPayload);
  const [model, config] = getModelConfig(task.providerModel, extracted.payload);
  return extracted.operation === "video_generate"
    ? buildGenerationBody(extracted.payload, model, config)
    : buildEditBody(extracted.payload, model, config);
}

export function buildApimartVideoGenerationBody(
  requestPayload: unknown,
  providerModel: string,
): ApimartVideoGenerationBody {
  const extracted = extractOperation(requestPayload);
  if (extracted.operation !== "video_generate")
    throw new ApimartVideosAdapterError("APIMart video request is not video_generate");
  const [model, config] = getModelConfig(providerModel, extracted.payload);
  return buildGenerationBody(extracted.payload, model, config);
}
export function buildApimartVideoEditBody(
  requestPayload: unknown,
  providerModel: string,
): ApimartVideoEditBody {
  const extracted = extractOperation(requestPayload);
  if (extracted.operation !== "video_edit")
    throw new ApimartVideosAdapterError("APIMart video request is not video_edit");
  const [model, config] = getModelConfig(providerModel, extracted.payload);
  return buildEditBody(extracted.payload, model, config);
}

function parseCompletedOutputs(task: RecordValue): ProviderStatusObservation {
  const videos =
    isRecord(task.result) && Array.isArray(task.result.videos) ? task.result.videos : undefined;
  if (!videos?.length)
    return failed("provider_result_invalid", "APIMart completed task did not contain video URLs");
  try {
    const outputs = videos.flatMap((video, videoIndex) => {
      if (!isRecord(video)) throw new Error("video");
      const urls = Array.isArray(video.url) ? video.url : [video.url];
      return urls.map((url, index) => ({
        sourceUrl: safeHttpUrl(url, `result.videos[${videoIndex}].url[${index}]`),
        mediaType: "video" as const,
        index,
      }));
    });
    return outputs.length
      ? { kind: "succeeded", outputs }
      : failed("provider_result_invalid", "APIMart completed task did not contain video URLs");
  } catch {
    return failed(
      "provider_result_invalid",
      "APIMart completed task contained an invalid video URL",
    );
  }
}

export function parseApimartVideoTaskStatus(value: unknown): ProviderStatusObservation {
  if (!isRecord(value) || !isRecord(value.data))
    return failed("provider_status_invalid", "APIMart task status response was invalid");
  const task = value.data;
  const status = typeof task.status === "string" ? task.status.trim().toLowerCase() : "";
  if (status === "completed") return parseCompletedOutputs(task);
  if (status === "failed") {
    const error = isRecord(task.error) ? task.error : undefined;
    const message =
      typeof error?.message === "string" && error.message.trim()
        ? error.message.trim().slice(0, 500)
        : "APIMart task failed";
    return apimartTaskFailure(message);
  }
  if (status === "cancelled") return failed("provider_cancelled", "APIMart task was cancelled");
  if (["pending", "processing", "submitted", "queued", "in_progress"].includes(status))
    return { kind: "pending" };
  return failed(
    "provider_status_unknown",
    status ? `APIMart task returned unknown status: ${status}` : "APIMart task status was missing",
  );
}

function apiCode(value: unknown): number | undefined {
  if (!isRecord(value)) return undefined;
  if (isRecord(value.error) && typeof value.error.code === "number") return value.error.code;
  return typeof value.code === "number" ? value.code : undefined;
}
async function readJson(response: Response, operation: string): Promise<unknown> {
  const text = await readApimartText(response, operation);
  if (text.length > APIMART_VIDEO_MAX_RESPONSE_BYTES)
    throw new ApimartVideosAdapterError(`APIMart ${operation} response body is too large`);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApimartVideosAdapterError(`APIMart ${operation} response was not valid JSON`);
  }
}
export function createApimartVideosProviderAdapter(
  options: ApimartVideosProviderOptions,
): ProviderPort {
  const apiKey = requiredString(options.apiKey, "APIMart API key");
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? APIMART_VIDEO_DEFAULT_BASE_URL);
  const fetchImpl = options.fetchImpl ?? options.fetch ?? globalThis.fetch.bind(globalThis);
  const requestTimeoutMs = options.requestTimeoutMs ?? APIMART_VIDEO_DEFAULT_REQUEST_TIMEOUT_MS;
  const submitTimeoutMs = options.submitTimeoutMs ?? APIMART_SUBMIT_TIMEOUT_MS;
  if (!Number.isInteger(requestTimeoutMs) || requestTimeoutMs <= 0)
    throw new ApimartVideosAdapterError("APIMart request timeout must be a positive integer");
  async function request(
    operation: string,
    url: string,
    init: { method: "GET" | "POST"; body?: string },
  ): Promise<Response> {
    return requestApimart(
      fetchImpl,
      url,
      {
        method: init.method,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${apiKey}`,
          ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(init.body === undefined ? {} : { body: init.body }),
      },
      operation,
      init.method === "POST" ? submitTimeoutMs : requestTimeoutMs,
    );
  }
  return {
    supportsIdempotencyKey: false,
    async submit({ task, attempt }) {
      const prepared = prepareTask(task, attempt);
      const isEdit =
        "video_url" in prepared ||
        (isRecord(task.requestPayload) && task.requestPayload.operation === "video_edit");
      const body = await withApimartWebhook(
        prepared,
        { task, attempt },
        isEdit ? undefined : options.webhookUrl,
      );
      const response = await request(
        "video submission",
        `${baseUrl}/${APIMART_VIDEO_GENERATIONS_ENDPOINT}`,
        { method: "POST", body: JSON.stringify(body) },
      );
      if (!response.ok) return apimartSubmissionFailure(response.status);
      const json = await readJson(response, "video submission");
      const code = apiCode(json);
      if (code !== undefined && (code < 200 || code >= 300)) {
        return apimartSubmissionFailure(code, "API");
      }
      if (!isRecord(json) || !Array.isArray(json.data) || !isRecord(json.data[0]))
        throw new ApimartVideosAdapterError(
          "APIMart video submission response did not include task data",
        );
      return {
        kind: "accepted",
        providerRequestId: requiredString(json.data[0].task_id, "APIMart task_id"),
      };
    },
    async lookup({ task, attempt }) {
      prepareTask(task, attempt);
      return { kind: "unsupported" };
    },
    async status({ task, attempt }) {
      prepareTask(task, attempt);
      const response = await request(
        "task status",
        `${baseUrl}/v1/tasks/${encodeURIComponent(requiredString(attempt.providerRequestId, "APIMart provider task id"))}?language=zh`,
        { method: "GET" },
      );
      if (!response.ok)
        throw new ApimartVideosAdapterError(
          `APIMart task status request failed with HTTP ${response.status}`,
        );
      return parseApimartVideoTaskStatus(await readJson(response, "task status"));
    },
    async cancel({ task, attempt }) {
      prepareTask(task, attempt);
      return "not_supported";
    },
  };
}

export const createApimartVideoProviderAdapter = createApimartVideosProviderAdapter;
