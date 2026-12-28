import {
  type AIModel,
  type BuiltInVideoModel,
  extractImageTaskPayload,
  extractVideoTaskPayload,
  findToolModel,
  type GenerationTaskMoodboardMetadata,
  type GenerationTaskResult,
  type GenerationTaskSummary,
  getVideoModelConfig,
  IMAGE_MODEL_REGISTRY,
  isCatalogVideoModelId,
  type MidjourneyOptions,
  VIDEO_MODEL_REGISTRY,
} from "@repo/shared";
import { normalizeAspectRatio } from "./aspect-ratio";
import { writeGenerationBinding } from "./generation-binding";
import type { PlaceholderOptions } from "./image-assets/placeholder";
import { type ImageMeta, sanitizeMeta } from "./image-assets/sanitize";

type MediaType = "image" | "video";

interface TaskCanvasDetails {
  mediaType: MediaType;
  modelId: string;
  modelName: string;
  prompt: string;
  aspectRatio: string;
  imageSize: string;
  quality?: string;
  requestedWidth?: number;
  requestedHeight?: number;
  midjourneyOptions?: MidjourneyOptions;
  duration?: number;
  resolution?: string;
  sourceVideoUrl?: string;
  outputCount: number;
  moodboard?: GenerationTaskMoodboardMetadata;
  artifactIntent?: string;
  supersedesShapeIds?: string[];
}

interface BuildCanvasMetaOptions {
  userPrompt?: string;
  result: GenerationTaskResult;
  outputIndex: number;
  name: string;
}

function getModelName(modelId: string): string {
  const tool = findToolModel(modelId);
  if (tool) {
    return tool.displayName;
  }

  const image = IMAGE_MODEL_REGISTRY[modelId as AIModel];
  if (image) {
    return image.name;
  }

  const video = VIDEO_MODEL_REGISTRY[modelId as BuiltInVideoModel];
  if (video) {
    return video.name;
  }

  if (isCatalogVideoModelId(modelId)) {
    try {
      const catalogModel = getVideoModelConfig(modelId);
      if (catalogModel?.name) return catalogModel.name;
    } catch {}
  }

  return modelId;
}

function getTaskCanvasDetails(task: GenerationTaskSummary): TaskCanvasDetails {
  if (task.type === "video_generate") {
    const tagged = extractVideoTaskPayload(task.requestPayload);
    const payload = tagged.payload;
    const modelId = typeof payload.model === "string" ? payload.model : task.providerModel;
    return {
      mediaType: "video",
      modelId,
      modelName: getModelName(modelId),
      prompt: typeof payload.prompt === "string" ? payload.prompt : "",
      aspectRatio: typeof payload.aspectRatio === "string" ? payload.aspectRatio : "16:9",
      imageSize: "1K",
      duration: typeof payload.duration === "number" ? payload.duration : undefined,
      resolution: typeof payload.resolution === "string" ? payload.resolution : undefined,
      outputCount: 1,
      moodboard: tagged.metadata?.moodboard,
      artifactIntent: tagged.metadata?.agentArtifact?.intent,
      supersedesShapeIds: tagged.metadata?.agentArtifact?.supersedesShapeIds,
    };
  }

  if (task.type === "video_edit") {
    const payload = task.requestPayload as Record<string, unknown>;
    const modelId = typeof payload.model === "string" ? payload.model : task.providerModel;
    const aspectRatio =
      typeof payload.inputWidth === "number" && typeof payload.inputHeight === "number"
        ? normalizeAspectRatio(`${payload.inputWidth}:${payload.inputHeight}`)
        : "1:1";
    return {
      mediaType: "video",
      modelId,
      modelName: "Video edit",
      prompt: typeof payload.prompt === "string" ? payload.prompt : "",
      aspectRatio,
      imageSize: "1K",
      duration: typeof payload.inputDuration === "number" ? payload.inputDuration : undefined,
      resolution: typeof payload.resolution === "string" ? payload.resolution : undefined,
      sourceVideoUrl: typeof payload.videoUrl === "string" ? payload.videoUrl : undefined,
      outputCount: 1,
    };
  }

  const tagged = extractImageTaskPayload(task.requestPayload);
  if (tagged.operation === "generate") {
    const payload = tagged.payload;
    const modelId = payload.model ?? task.providerModel;
    const aspectRatio =
      payload.width && payload.height
        ? normalizeAspectRatio(`${payload.width}:${payload.height}`)
        : (payload.aspectRatio ?? "1:1");
    return {
      mediaType: "image",
      modelId,
      modelName: getModelName(modelId),
      prompt: payload.prompt,
      aspectRatio,
      imageSize: payload.imageSize ?? "1K",
      quality: payload.quality,
      requestedWidth: payload.width,
      requestedHeight: payload.height,
      midjourneyOptions: payload.midjourneyOptions,
      outputCount: payload.numberOfImages ?? 1,
      moodboard: tagged.metadata?.moodboard,
      artifactIntent: tagged.metadata?.agentArtifact?.intent,
      supersedesShapeIds: tagged.metadata?.agentArtifact?.supersedesShapeIds,
    };
  }

  if (tagged.operation === "upscale") {
    const modelId = task.providerModel;
    const modelName =
      tagged.payload.engine === "nano-banana-3"
        ? `Quality HD · ${tagged.payload.targetResolution ?? "2K"}`
        : `Fast HD · ${tagged.payload.upscaleFactor === "x4" ? "4×" : "2×"}`;
    return {
      mediaType: "image",
      modelId,
      modelName,
      prompt: `Upscale ${tagged.payload.upscaleFactor}`,
      aspectRatio: "1:1",
      imageSize: "1K",
      outputCount: 1,
    };
  }

  if (tagged.operation === "inpaint") {
    return {
      mediaType: "image",
      modelId: task.providerModel,
      modelName: "Studio edit",
      prompt: tagged.payload.prompt,
      aspectRatio: "1:1",
      imageSize: "1K",
      outputCount: 1,
    };
  }

  if (tagged.operation === "angle") {
    const { outputSize } = tagged.payload;
    return {
      mediaType: "image",
      modelId: task.providerModel,
      modelName: getModelName(task.providerModel),
      prompt: "Multi-angle",
      aspectRatio: outputSize
        ? normalizeAspectRatio(`${outputSize.width}:${outputSize.height}`)
        : "1:1",
      imageSize: "1K",
      requestedWidth: outputSize?.width,
      requestedHeight: outputSize?.height,
      outputCount: 1,
    };
  }

  if (tagged.operation === "bg_remove") {
    const modelId = task.providerModel;
    return {
      mediaType: "image",
      modelId,
      modelName: "Remove background",
      prompt: "Remove background",
      aspectRatio: "1:1",
      imageSize: "1K",
      outputCount: 1,
    };
  }

  if (tagged.operation === "vectorize") {
    const modelId = task.providerModel;
    return {
      mediaType: "image",
      modelId,
      modelName: getModelName(modelId),
      prompt: "Vectorize image",
      aspectRatio: "1:1",
      imageSize: "1K",
      outputCount: 1,
    };
  }

  if (tagged.operation === "expand") {
    const payload = tagged.payload;
    const modelId = task.providerModel;
    return {
      mediaType: "image",
      modelId,
      modelName: "Expand",
      prompt: payload.prompt || "Expand image",
      aspectRatio: normalizeAspectRatio(`${payload.targetWidth}:${payload.targetHeight}`),
      imageSize: "1K",
      requestedWidth: payload.targetWidth,
      requestedHeight: payload.targetHeight,
      outputCount: 1,
    };
  }

  const modelId = task.providerModel;
  return {
    mediaType: "image",
    modelId,
    modelName: "Split layers",
    prompt: "Decompose image",
    aspectRatio: "1:1",
    imageSize: "1K",
    outputCount: 1,
  };
}

export function getTaskPlaceholderCount(task: GenerationTaskSummary): number {
  return Math.max(1, getTaskCanvasDetails(task).outputCount);
}

export function buildPlaceholderOptionsFromTask(
  task: GenerationTaskSummary,
  outputIndex: number,
): PlaceholderOptions {
  const details = getTaskCanvasDetails(task);
  return {
    taskId: task.id,
    outputIndex,
    aspectRatio: details.aspectRatio,
    modelId: details.modelId,
    modelName: details.modelName,
    prompt: details.prompt,
    imageSize: details.imageSize,
    mediaType: details.mediaType,
    source: "generating",
    ...(details.artifactIntent ? { artifactIntent: details.artifactIntent } : {}),
    ...(details.supersedesShapeIds?.length
      ? { supersedesShapeIds: details.supersedesShapeIds }
      : {}),
    ...(details.quality ? { quality: details.quality } : {}),
    ...(details.requestedWidth ? { requestedWidth: details.requestedWidth } : {}),
    ...(details.requestedHeight ? { requestedHeight: details.requestedHeight } : {}),
    ...(details.midjourneyOptions ? { midjourneyOptions: details.midjourneyOptions } : {}),
    ...(details.duration ? { duration: details.duration } : {}),
    ...(details.resolution ? { resolution: details.resolution } : {}),
    ...(details.sourceVideoUrl ? { sourceVideoUrl: details.sourceVideoUrl } : {}),
  };
}

export function buildCanvasMetaFromTaskResult(
  task: GenerationTaskSummary,
  options: BuildCanvasMetaOptions,
): ImageMeta {
  const details = getTaskCanvasDetails(task);
  const mediaIdField =
    options.result.mediaType === "video"
      ? { videoUrl: options.result.url, imageId: options.result.mediaId }
      : { imageId: options.result.mediaId };

  const baseMeta = sanitizeMeta({
    source: "ai-generated",
    name: options.name,
    mediaType: options.result.mediaType,
    ...mediaIdField,
    modelId: details.modelId,
    modelName: details.modelName,
    prompt: options.userPrompt ?? details.prompt,
    aspectRatio: details.aspectRatio,
    imageSize: details.imageSize,
    quality: details.quality,
    requestedWidth: details.requestedWidth,
    requestedHeight: details.requestedHeight,
    midjourneyOptions: details.midjourneyOptions,
    duration: details.duration,
    resolution: details.resolution,
    sourceVideoUrl: details.sourceVideoUrl,
    moodboard: details.moodboard,
    artifactIntent: details.artifactIntent,
    supersedesShapeIds: details.supersedesShapeIds,
    generatedAt: Date.now(),
  });

  return writeGenerationBinding(baseMeta, {
    version: 1,
    taskId: task.id,
    outputIndex: options.outputIndex,
    status: "applied",
    mediaType: options.result.mediaType,
    mediaId: options.result.mediaId,
  }) as ImageMeta;
}
