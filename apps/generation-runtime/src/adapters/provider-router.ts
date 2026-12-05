import { FAL_ORDINARY_IMAGE_MODEL_CONFIGS } from "@repo/generation-core";
import type { ProviderPort, WorkflowTaskRecord } from "../workflow/contracts";
import {
  buildApimartSeedreamLayerizeSubmission,
  createApimartSeedreamLayerizeProviderAdapter,
} from "./apimart/decompose";
import type { ApimartWebhookUrl } from "./apimart/http";
import {
  APIMART_IMAGE_MODEL_CONFIGS,
  buildApimartImageSubmission,
  createApimartImagesProviderAdapter,
} from "./apimart/images";
import {
  APIMART_MIDJOURNEY_MODEL_CONFIGS,
  buildApimartMidjourneySubmission,
  createApimartMidjourneyProviderAdapter,
} from "./apimart/midjourney";
import {
  APIMART_VIDEO_GENERATIONS_ENDPOINT,
  APIMART_VIDEO_MODEL_CONFIGS,
  buildApimartVideoEditBody,
  buildApimartVideoGenerationBody,
  createApimartVideosProviderAdapter,
} from "./apimart/videos";
import { readCompiledSubmission } from "./execution-spec";
import {
  buildFalBriaLayerizeSubmission,
  buildFalExpandSubmission,
  buildFalToolImageSubmission,
  createFalBriaLayerizeProviderAdapter,
  createFalExpandProviderAdapter,
  createFalOrdinaryImagesProviderAdapter,
  createFalToolImagesProviderAdapter,
} from "./fal";
import type { FalWebhookUrl } from "./fal/http";
import { buildFalTaskImageSubmission } from "./fal/ordinary-images";

export type ProviderSubmissionInput = {
  endpoint: string;
  input: Record<string, unknown>;
};

type ProviderRouterOptions = {
  falApiKey?: string;
  falWebhookUrl?: FalWebhookUrl;
  apimartApiKey?: string;
  apimartWebhookUrl?: ApimartWebhookUrl;
};

function operation(task: WorkflowTaskRecord): string {
  const payload = task.requestPayload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return "generate";
  const record = payload as Record<string, unknown>;
  if (typeof record.operation === "string") return record.operation;
  if ("videoUrl" in record) return "video_edit";
  return task.providerModel in APIMART_VIDEO_MODEL_CONFIGS ? "video_generate" : "generate";
}

function isFalOrdinaryModel(model: string): boolean {
  return model in FAL_ORDINARY_IMAGE_MODEL_CONFIGS;
}

function isApimartImageModel(model: string): boolean {
  return model in APIMART_IMAGE_MODEL_CONFIGS;
}

export function buildProviderSubmissionInput(task: WorkflowTaskRecord): ProviderSubmissionInput {
  const spec = readCompiledSubmission(task);
  if (spec) return { endpoint: spec.endpoint, input: spec.input };
  const taskOperation = operation(task);
  if (
    task.provider === "fal" &&
    taskOperation === "generate" &&
    isFalOrdinaryModel(task.providerModel)
  ) {
    const { endpoint, input } = buildFalTaskImageSubmission(task);
    return { endpoint, input };
  }
  if (task.provider === "fal" && (taskOperation === "upscale" || taskOperation === "bg_remove")) {
    return buildFalToolImageSubmission(task);
  }
  if (task.provider === "fal" && taskOperation === "decompose") {
    return buildFalBriaLayerizeSubmission(task);
  }
  if (task.provider === "apimart" && taskOperation === "decompose") {
    const submission = buildApimartSeedreamLayerizeSubmission(task);
    return { endpoint: submission.endpoint, input: submission.input };
  }
  if (task.provider === "fal" && taskOperation === "expand") {
    const submission = buildFalExpandSubmission(task);
    if (submission.kind !== "ready") {
      throw new Error("fal expand input requires durable URL preparation");
    }
    return { endpoint: submission.endpoint, input: submission.input };
  }
  if (
    task.provider === "apimart" &&
    ((taskOperation === "generate" && isApimartImageModel(task.providerModel)) ||
      (taskOperation === "inpaint" && task.providerModel === "gpt-image-2-official"))
  ) {
    return buildApimartImageSubmission(task);
  }
  if (
    task.provider === "apimart" &&
    taskOperation === "generate" &&
    task.providerModel in APIMART_MIDJOURNEY_MODEL_CONFIGS
  ) {
    return buildApimartMidjourneySubmission(task);
  }
  if (task.provider === "apimart" && task.providerModel in APIMART_VIDEO_MODEL_CONFIGS) {
    const input =
      taskOperation === "video_edit"
        ? buildApimartVideoEditBody(task.requestPayload, task.providerModel)
        : buildApimartVideoGenerationBody(task.requestPayload, task.providerModel);
    return { endpoint: APIMART_VIDEO_GENERATIONS_ENDPOINT, input };
  }
  throw new Error("unsupported_generation_capability");
}

export function createProviderRouter(options: ProviderRouterOptions): ProviderPort {
  const falKey = options.falApiKey?.trim();
  const apimartKey = options.apimartApiKey?.trim();
  const falOptions = { apiKey: falKey ?? "", webhookUrl: options.falWebhookUrl };
  const falOrdinary = falKey ? createFalOrdinaryImagesProviderAdapter(falOptions) : null;
  const falTools = falKey ? createFalToolImagesProviderAdapter(falOptions) : null;
  const falDecompose = falKey ? createFalBriaLayerizeProviderAdapter(falOptions) : null;
  const falExpand = falKey ? createFalExpandProviderAdapter(falOptions) : null;
  const apimartImages = apimartKey
    ? createApimartImagesProviderAdapter({
        apiKey: apimartKey,
        webhookUrl: options.apimartWebhookUrl,
      })
    : null;
  const apimartDecompose = apimartKey
    ? createApimartSeedreamLayerizeProviderAdapter({
        apiKey: apimartKey,
        webhookUrl: options.apimartWebhookUrl,
      })
    : null;
  const apimartVideos = apimartKey
    ? createApimartVideosProviderAdapter({
        apiKey: apimartKey,
        webhookUrl: options.apimartWebhookUrl,
      })
    : null;
  const apimartMidjourney = apimartKey
    ? createApimartMidjourneyProviderAdapter({ apiKey: apimartKey })
    : null;

  function select(task: WorkflowTaskRecord): ProviderPort {
    const spec = readCompiledSubmission(task);
    if (spec) {
      const adapters = {
        "fal-image": falOrdinary,
        "fal-tool-image": falTools,
        "fal-decompose": falDecompose,
        "fal-expand": falExpand,
        "apimart-image": apimartImages,
        "apimart-decompose": apimartDecompose,
        "apimart-video": apimartVideos,
        "apimart-midjourney": apimartMidjourney,
      };
      const adapter = adapters[spec.adapterKind];
      if (!adapter) throw new Error("Provider API key is required for this generation capability");
      return adapter;
    }
    const taskOperation = operation(task);
    if (
      task.provider === "fal" &&
      taskOperation === "generate" &&
      isFalOrdinaryModel(task.providerModel)
    ) {
      if (!falOrdinary) throw new Error("FAL_KEY is required for this generation capability");
      return falOrdinary;
    }
    if (task.provider === "fal" && (taskOperation === "upscale" || taskOperation === "bg_remove")) {
      if (!falTools) throw new Error("FAL_KEY is required for this generation capability");
      return falTools;
    }
    if (task.provider === "fal" && taskOperation === "decompose") {
      if (!falDecompose) throw new Error("FAL_KEY is required for this generation capability");
      return falDecompose;
    }
    if (task.provider === "apimart" && taskOperation === "decompose") {
      if (!apimartDecompose) {
        throw new Error("APIMART_API_KEY is required for this generation capability");
      }
      return apimartDecompose;
    }
    if (task.provider === "fal" && taskOperation === "expand") {
      if (!falExpand) throw new Error("FAL_KEY is required for this generation capability");
      return falExpand;
    }
    if (
      task.provider === "apimart" &&
      ((taskOperation === "generate" && isApimartImageModel(task.providerModel)) ||
        (taskOperation === "inpaint" && task.providerModel === "gpt-image-2-official"))
    ) {
      if (!apimartImages) {
        throw new Error("APIMART_API_KEY is required for this generation capability");
      }
      return apimartImages;
    }
    if (
      task.provider === "apimart" &&
      taskOperation === "generate" &&
      task.providerModel in APIMART_MIDJOURNEY_MODEL_CONFIGS
    ) {
      if (!apimartMidjourney) {
        throw new Error("APIMART_API_KEY is required for this generation capability");
      }
      return apimartMidjourney;
    }
    if (task.provider === "apimart" && task.providerModel in APIMART_VIDEO_MODEL_CONFIGS) {
      if (!apimartVideos) {
        throw new Error("APIMART_API_KEY is required for this generation capability");
      }
      return apimartVideos;
    }
    throw new Error("unsupported_generation_capability");
  }

  return {
    supportsIdempotencyKey: false,
    async validateSubmission(input) {
      select(input.task);
      const submission = buildProviderSubmissionInput(input.task);
      if (submission.endpoint !== input.attempt.providerEndpoint) {
        throw new Error("provider submission endpoint does not match the prepared attempt");
      }
    },
    async submit(input) {
      return select(input.task).submit(input);
    },
    async lookup(input) {
      return select(input.task).lookup(input);
    },
    async status(input) {
      return select(input.task).status(input);
    },
    async cancel(input) {
      return select(input.task).cancel(input);
    },
  };
}
