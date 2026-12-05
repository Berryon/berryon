import { parseFalSubmissionResponse } from "@repo/generation-core";
import type {
  PreparedAttempt,
  ProviderOutput,
  ProviderPort,
  WorkflowTaskRecord,
} from "../../workflow/contracts";
import { readCompiledSubmission } from "../execution-spec";
import {
  type DirectImageUrl,
  prepareImageInput,
  requireDirectImageUrl,
} from "../input-preparation";
import {
  createFalHttpClient,
  type FalHttpClientOptions,
  FalProtocolError,
  falSubmissionPath,
  readFalJsonResponse,
  readFalQueueResult,
  readFalSubmissionFailure,
} from "./http";

export const FLUX_OUTPAINT_ENDPOINT = "fal-ai/flux-2-pro/outpaint";
export const MAX_EXPAND_PIXELS = 17_000_000;

const SUPPORTED_PROVIDER = "fal";
const SUPPORTED_OPERATION = "expand";

type RecordValue = Record<string, unknown>;

export type ExpandMargins = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

export type ExpandGeometryInput = {
  sourceWidth: number;
  sourceHeight: number;
  targetWidth: number;
  targetHeight: number;
  offsetX: number;
  offsetY: number;
  /** Optional decoded dimensions when the stored source metadata differs. */
  actualWidth?: number;
  actualHeight?: number;
};

export type ActualExpandGeometry = {
  actualWidth: number;
  actualHeight: number;
  targetWidth: number;
  targetHeight: number;
  offsetX: number;
  offsetY: number;
};

export type FalExpandInput = {
  image_url: string;
  expand_left: number;
  expand_right: number;
  expand_top: number;
  expand_bottom: number;
  auto_crop: false;
  enable_safety_checker: true;
  output_format: "jpeg";
};

export type FalExpandSubmission = {
  kind: "ready";
  endpoint: typeof FLUX_OUTPAINT_ENDPOINT;
  input: FalExpandInput;
  geometry: ActualExpandGeometry;
  inputPreparation: DirectImageUrl;
};

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredInteger(value: unknown, field: string, minimum: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum) {
    throw new Error(`expand ${field} must be an integer >= ${minimum}`);
  }
  return value;
}

function getActualDimensions(input: ExpandGeometryInput): {
  actualWidth: number;
  actualHeight: number;
} {
  const hasActualWidth = input.actualWidth !== undefined;
  const hasActualHeight = input.actualHeight !== undefined;
  if (hasActualWidth !== hasActualHeight) {
    throw new Error("expand actualWidth and actualHeight must be provided together");
  }

  return {
    actualWidth: requiredInteger(input.actualWidth ?? input.sourceWidth, "actualWidth", 1),
    actualHeight: requiredInteger(input.actualHeight ?? input.sourceHeight, "actualHeight", 1),
  };
}

function assertGeometryFits(geometry: ActualExpandGeometry): void {
  if (geometry.targetWidth * geometry.targetHeight > MAX_EXPAND_PIXELS) {
    throw new Error("Expanded image exceeds the maximum output size");
  }
  if (geometry.offsetX < 0 || geometry.offsetY < 0) {
    throw new Error("Expand offset cannot be negative");
  }
  if (
    geometry.offsetX + geometry.actualWidth > geometry.targetWidth ||
    geometry.offsetY + geometry.actualHeight > geometry.targetHeight
  ) {
    throw new Error("Source image must fit inside expanded canvas");
  }
}

/**
 * Reproduce the old worker's dimension scaling and fit checks without reading
 * or mutating image bytes. If decoded dimensions are omitted, the declared
 * source dimensions are treated as the actual dimensions.
 */
export function buildExpandGeometry(input: ExpandGeometryInput): ActualExpandGeometry {
  const sourceWidth = requiredInteger(input.sourceWidth, "sourceWidth", 1);
  const sourceHeight = requiredInteger(input.sourceHeight, "sourceHeight", 1);
  const targetWidth = requiredInteger(input.targetWidth, "targetWidth", 1);
  const targetHeight = requiredInteger(input.targetHeight, "targetHeight", 1);
  const offsetX = requiredInteger(input.offsetX, "offsetX", 0);
  const offsetY = requiredInteger(input.offsetY, "offsetY", 0);
  const { actualWidth, actualHeight } = getActualDimensions(input);

  const scaleX = actualWidth / sourceWidth;
  const scaleY = actualHeight / sourceHeight;
  const geometry: ActualExpandGeometry = {
    actualWidth,
    actualHeight,
    targetWidth: Math.round(targetWidth * scaleX),
    targetHeight: Math.round(targetHeight * scaleY),
    offsetX: Math.round(offsetX * scaleX),
    offsetY: Math.round(offsetY * scaleY),
  };

  assertGeometryFits(geometry);
  return geometry;
}

export function getExpandMargins(geometry: ActualExpandGeometry): ExpandMargins {
  assertGeometryFits(geometry);
  return {
    left: geometry.offsetX,
    right: geometry.targetWidth - geometry.offsetX - geometry.actualWidth,
    top: geometry.offsetY,
    bottom: geometry.targetHeight - geometry.offsetY - geometry.actualHeight,
  };
}

/** Build the exact Flux outpaint input used by the old API implementation. */
export function buildFluxOutpaintInput(imageUrl: string, margins: ExpandMargins): FalExpandInput {
  const safeImageUrl = requireDirectImageUrl(imageUrl, "fal expand image_url");
  const marginValues = [margins.left, margins.right, margins.top, margins.bottom];
  for (const value of marginValues) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error("fal expand margin must be a non-negative integer");
    }
  }

  return {
    image_url: safeImageUrl,
    expand_left: margins.left,
    expand_right: margins.right,
    expand_top: margins.top,
    expand_bottom: margins.bottom,
    auto_crop: false,
    enable_safety_checker: true,
    output_format: "jpeg",
  };
}

/** Alias for callers that do not need the historical Flux-specific name. */
export function buildFalExpandInput(
  imageUrl: string,
  geometry: ActualExpandGeometry,
): FalExpandInput {
  return buildFluxOutpaintInput(imageUrl, getExpandMargins(geometry));
}

function extractExpandPayload(task: WorkflowTaskRecord): RecordValue {
  if (
    !isRecord(task.requestPayload) ||
    task.requestPayload.operation !== SUPPORTED_OPERATION ||
    !isRecord(task.requestPayload.payload)
  ) {
    throw new Error("fal expand adapter requires a tagged expand operation");
  }
  return task.requestPayload.payload;
}

function assertSupportedTask(task: WorkflowTaskRecord, attempt?: PreparedAttempt): void {
  if (
    task.provider !== SUPPORTED_PROVIDER ||
    task.providerModel !== FLUX_OUTPAINT_ENDPOINT ||
    (attempt !== undefined && attempt.providerEndpoint !== FLUX_OUTPAINT_ENDPOINT)
  ) {
    throw new Error("fal expand adapter does not support this task");
  }
}

function geometryFromPayload(
  payload: RecordValue,
  options: Pick<ExpandGeometryInput, "actualWidth" | "actualHeight"> = {},
): ActualExpandGeometry {
  return buildExpandGeometry({
    sourceWidth: payload.sourceWidth as number,
    sourceHeight: payload.sourceHeight as number,
    targetWidth: payload.targetWidth as number,
    targetHeight: payload.targetHeight as number,
    offsetX: payload.offsetX as number,
    offsetY: payload.offsetY as number,
    actualWidth: payload.actualWidth as number | undefined,
    actualHeight: payload.actualHeight as number | undefined,
    ...options,
  });
}

export type BuildFalExpandSubmissionOptions = Pick<
  ExpandGeometryInput,
  "actualWidth" | "actualHeight"
>;

export function buildFalExpandSubmission(
  task: WorkflowTaskRecord,
  options: BuildFalExpandSubmissionOptions = {},
): FalExpandSubmission {
  assertSupportedTask(task);
  const payload = extractExpandPayload(task);
  const geometry = geometryFromPayload(payload, options);
  const inputPreparation = prepareImageInput(payload.imageData, {
    fieldName: "expand-source",
  });

  return {
    kind: "ready",
    endpoint: FLUX_OUTPAINT_ENDPOINT,
    input: buildFalExpandInput(inputPreparation.url, geometry),
    geometry,
    inputPreparation,
  };
}

function providerRequestId(attempt: PreparedAttempt): string {
  if (typeof attempt.providerRequestId !== "string" || attempt.providerRequestId.length === 0) {
    throw new Error("fal provider request id is missing");
  }
  return encodeURIComponent(attempt.providerRequestId);
}

function optionalDimension(value: unknown, field: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`fal expand result ${field} is invalid`);
  }
  return value;
}

export function parseFalExpandResult(value: unknown): ProviderOutput {
  if (!isRecord(value)) throw new Error("fal expand result is invalid");
  const image = Array.isArray(value.images) ? value.images[0] : value.image;
  if (!isRecord(image)) throw new Error("fal expand result image is missing");
  const width = optionalDimension(image.width, "width");
  const height = optionalDimension(image.height, "height");

  return {
    sourceUrl: requireDirectImageUrl(image.url, "fal expand result image.url"),
    mediaType: "image",
    index: 0,
    ...(width === undefined ? {} : { width }),
    ...(height === undefined ? {} : { height }),
  };
}

function supportedEndpoint(task: WorkflowTaskRecord, attempt: PreparedAttempt): string {
  const spec = readCompiledSubmission(task, "fal-expand", attempt);
  if (spec) return spec.endpoint;
  assertSupportedTask(task, attempt);
  return FLUX_OUTPAINT_ENDPOINT;
}

export function createFalExpandProviderAdapter(options: FalHttpClientOptions): ProviderPort {
  const request = createFalHttpClient(options);

  return {
    supportsIdempotencyKey: false,

    async submit({ task, attempt }) {
      const submission =
        readCompiledSubmission(task, "fal-expand", attempt) ?? buildFalExpandSubmission(task);
      if (attempt.providerEndpoint !== submission.endpoint) {
        throw new Error("fal expand adapter received an unsupported endpoint");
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
      const result = await readFalQueueResult(
        request,
        `/${endpoint}/requests/${providerRequestId(attempt)}`,
      );
      if (result.kind !== "completed") return result;

      try {
        return { kind: "succeeded", outputs: [parseFalExpandResult(result.body)] };
      } catch {
        throw new FalProtocolError("fal provider returned an invalid image result");
      }
    },

    async cancel({ task, attempt }) {
      const endpoint = supportedEndpoint(task, attempt);
      const response = await request(
        "PUT",
        `/${endpoint}/requests/${providerRequestId(attempt)}/cancel`,
      );
      return response.ok ? "cancelled" : "unknown";
    },
  };
}
