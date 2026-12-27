import { createHash } from "node:crypto";
import {
  APIMART_IMAGE_GENERATION_TIMEOUT_MS,
  APIMART_REQUEST_TIMEOUT_MS,
  type DecomposeProcessingMode,
  MAX_UPLOAD_SIZE,
} from "@repo/shared";
import {
  ApimartApiError,
  ApimartTimeoutError,
  defaultProviderFetch,
  fetchWithTimeout,
  type ProviderFetch,
  readTimedResponseBody,
  readTimedResponseJson,
} from "./apimart-provider-http";
import { prepareImage } from "./image-processing";
import { getActiveApimartCredentials, getActiveMediaByok } from "./media-byok-context";
import { parseRetryAfterMs, withProviderRateLimitRetry } from "./provider-retry";
import { uploadToR2 } from "./r2";
import { isSelfHostLocalMediaUrl, resolveUpstreamImageUrl } from "./resolve-upstream-media-url";

export const SEEDREAM_LAYERIZE_MODEL = "seedream-5-0-pro";
const POLL_INTERVAL_MS = 5_000;

type RecordValue = Record<string, unknown>;

interface ApimartLayer {
  z_index?: number;
  bounding_box?: {
    absolute?: number[];
    normalized?: number[];
  } | null;
  name?: string | null;
  description?: string | null;
}

interface ApimartLayerizeOutput {
  images?: Array<{
    url?: string[];
    output_formats?: string[];
    layers?: ApimartLayer[];
  }>;
}

export interface SeedreamLayerizeResult {
  layers: Array<{
    url: string;
    contentType: string;
    zIndex: number;
    boundingBox?: {
      absolute: [number, number, number, number];
      normalized: [number, number, number, number];
    };
    name?: string;
    description?: string;
  }>;
  providerRequestId?: string;
}

export function buildSeedreamLayerizeBody(params: {
  imageUrl: string;
  mode?: DecomposeProcessingMode;
}) {
  return {
    model: SEEDREAM_LAYERIZE_MODEL,
    image_urls: [params.imageUrl],
    layer_decomposition: true,
    size: params.mode === "quality" ? "2K" : "1K",
    output_format: "jpeg",
    nsfw_check: true,
  } as const;
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fourNumbers(value: number[] | undefined): [number, number, number, number] | null {
  if (value?.length !== 4 || value.some((entry) => !Number.isFinite(entry))) {
    return null;
  }
  return [value[0], value[1], value[2], value[3]];
}

function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() !== value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export async function prepareLayerizeImageUrl(
  imageUrl: string,
  deadlineMs: number,
  fetch: ProviderFetch = defaultProviderFetch,
): Promise<string> {
  if (isSelfHostLocalMediaUrl(imageUrl)) return resolveUpstreamImageUrl(imageUrl);
  const label = "APIMart layerize input conversion";
  const timed = await fetchWithTimeout(
    fetch,
    imageUrl,
    { method: "GET", headers: { Accept: "image/*" } },
    { requestTimeoutMs: APIMART_REQUEST_TIMEOUT_MS, deadlineMs, label },
  );
  if (!timed.response.ok) {
    timed.abort();
    throw new ApimartApiError(`Failed to download layerize input: HTTP ${timed.response.status}`);
  }
  const source = await readTimedResponseBody(timed, {
    requestTimeoutMs: APIMART_REQUEST_TIMEOUT_MS,
    deadlineMs,
    label,
  });
  const bytes = Buffer.from(source);
  if (bytes.length > MAX_UPLOAD_SIZE) throw new Error("Layerize input exceeds 20MB");
  const prepared = await prepareImage(bytes, { format: "jpeg-or-png" });
  if (prepared.data.equals(bytes)) return imageUrl;
  if (prepared.data.length > MAX_UPLOAD_SIZE)
    throw new Error("Prepared layerize input exceeds 20MB");
  const digest = createHash("sha256").update(prepared.data).digest("hex");
  const result = await uploadToR2({
    key: `generation-prepared/legacy/${digest}.${prepared.mimeType.split("/")[1]}`,
    data: prepared.data,
    contentType: prepared.mimeType,
  });
  return resolveUpstreamImageUrl(result.url);
}

export function normalizeSeedreamLayerizeOutput(
  output: ApimartLayerizeOutput,
): SeedreamLayerizeResult["layers"] {
  const image = output.images?.[0];
  if (!image || !Array.isArray(image.url) || !Array.isArray(image.layers)) return [];

  return image.layers
    .map((layer, index) => {
      const url = safeHttpUrl(image.url?.[index]);
      if (!url || !Number.isInteger(layer.z_index)) return null;

      const absolute = fourNumbers(layer.bounding_box?.absolute);
      const normalized = fourNumbers(layer.bounding_box?.normalized);
      const boundingBox = absolute && normalized ? { absolute, normalized } : undefined;
      const format = image.output_formats?.[index]?.toLowerCase();

      return {
        url,
        contentType: format === "jpeg" || format === "jpg" ? "image/jpeg" : "image/png",
        zIndex: layer.z_index as number,
        ...(boundingBox ? { boundingBox } : {}),
        ...(layer.name ? { name: layer.name } : {}),
        ...(layer.description ? { description: layer.description } : {}),
      };
    })
    .filter((layer): layer is NonNullable<typeof layer> => layer !== null)
    .sort((left, right) => left.zIndex - right.zIndex);
}

function apiError(value: unknown) {
  if (!isRecord(value) || !isRecord(value.error)) return null;
  return {
    code: typeof value.error.code === "number" ? value.error.code : undefined,
    message:
      typeof value.error.message === "string"
        ? value.error.message
        : "APIMart layer decomposition failed",
    type: typeof value.error.type === "string" ? value.error.type : undefined,
  };
}

async function requestJson(
  url: string,
  init: { method: "GET" | "POST"; headers: Record<string, string>; body?: string },
  deadlineMs: number,
): Promise<unknown> {
  return withProviderRateLimitRetry(
    async () => {
      const label = `APIMart ${init.method} ${new URL(url).pathname}`;
      const timed = await fetchWithTimeout(defaultProviderFetch, url, init, {
        requestTimeoutMs: APIMART_REQUEST_TIMEOUT_MS,
        deadlineMs,
        label,
      });
      const json = await readTimedResponseJson(timed, {
        requestTimeoutMs: APIMART_REQUEST_TIMEOUT_MS,
        deadlineMs,
        label,
      });
      const error = apiError(json);
      if (!timed.response.ok || error) {
        const message =
          error?.message || `APIMart request failed with HTTP ${timed.response.status}`;
        throw new ApimartApiError(
          message,
          timed.response.status,
          error?.code,
          error?.type,
          parseRetryAfterMs(timed.response.headers.get("retry-after"), message),
        );
      }
      return json;
    },
    {
      label: `APIMart ${init.method} ${new URL(url).pathname}`,
      maxRetries:
        init.method === "GET" && getActiveMediaByok()?.taskProvider === "apimart" ? 0 : undefined,
    },
  );
}

function submittedTaskId(value: unknown): string {
  if (!isRecord(value) || !Array.isArray(value.data) || !isRecord(value.data[0])) {
    throw new ApimartApiError("APIMart layer decomposition response did not include task data");
  }
  const taskId = value.data[0].task_id;
  if (typeof taskId !== "string" || taskId.length === 0) {
    throw new ApimartApiError("APIMart layer decomposition response did not include a task_id");
  }
  return taskId;
}

async function pollTask(
  baseUrl: string,
  apiKey: string,
  taskId: string,
  deadlineMs: number,
): Promise<RecordValue> {
  while (Date.now() <= deadlineMs) {
    const json = await requestJson(
      `${baseUrl}/v1/tasks/${encodeURIComponent(taskId)}?language=zh`,
      { method: "GET", headers: { Authorization: `Bearer ${apiKey}` } },
      deadlineMs,
    );
    if (!isRecord(json) || !isRecord(json.data)) {
      throw new ApimartApiError(`APIMart status response did not include task data: ${taskId}`);
    }
    const task = json.data;
    const status = task.status;
    if (status === "completed") return task;
    if (status === "failed" || status === "cancelled") {
      const message =
        isRecord(task.error) && typeof task.error.message === "string"
          ? task.error.message
          : `APIMart task ${taskId} ${status}`;
      throw new ApimartApiError(message, undefined, undefined, undefined, undefined, task.error);
    }
    if (
      typeof status === "string" &&
      !["pending", "processing", "submitted", "queued", "in_progress"].includes(status)
    ) {
      throw new ApimartApiError(`APIMart task ${taskId} returned unknown status: ${status}`);
    }
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(POLL_INTERVAL_MS, Math.max(0, deadlineMs - Date.now()))),
    );
  }
  throw new ApimartTimeoutError(
    `APIMart layer decomposition timed out after ${APIMART_IMAGE_GENERATION_TIMEOUT_MS}ms`,
  );
}

export async function runSeedreamLayerize(params: {
  imageUrl: string;
  mode?: DecomposeProcessingMode;
  onProviderRequestId?: (requestId: string) => void;
}): Promise<SeedreamLayerizeResult> {
  const credentials = getActiveApimartCredentials();
  if (!credentials.apiKey) {
    throw new Error("APIMART_API_KEY not set, so Seedream layer decomposition is unavailable");
  }

  const baseUrl = credentials.baseUrl.replace(/\/+$/, "");
  const deadlineMs = Date.now() + APIMART_IMAGE_GENERATION_TIMEOUT_MS;
  const imageUrl = await prepareLayerizeImageUrl(params.imageUrl, deadlineMs);
  const submitted = await requestJson(
    `${baseUrl}/v1/images/generations`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credentials.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(buildSeedreamLayerizeBody({ ...params, imageUrl })),
    },
    deadlineMs,
  );
  const taskId = submittedTaskId(submitted);
  await params.onProviderRequestId?.(taskId);

  return downloadSeedreamLayers(baseUrl, credentials.apiKey, taskId, deadlineMs);
}

export async function downloadSeedreamLayers(
  baseUrl: string,
  apiKey: string,
  taskId: string,
  deadlineMs: number,
): Promise<SeedreamLayerizeResult> {
  const task = await pollTask(baseUrl, apiKey, taskId, deadlineMs);
  const result = isRecord(task.result) ? (task.result as ApimartLayerizeOutput) : {};
  const layers = normalizeSeedreamLayerizeOutput(result);
  if (layers.length === 0) {
    throw new ApimartApiError("Seedream 5 Pro Layerize returned no layers");
  }
  return { layers, providerRequestId: taskId };
}
