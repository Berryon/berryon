import type { TaggedImageTaskPayload } from "@repo/shared";
import type { ClaimedTaskExecutionPayload } from "./generation-task-repository";

function summarizeReferenceImageForLog(reference: string, index: number) {
  if (!reference.startsWith("data:")) {
    return reference;
  }

  const mimeMatch = /^data:([^;,]+)/.exec(reference);
  return {
    index,
    type: mimeMatch?.[1] ?? "data-url",
    length: reference.length,
  };
}

export function buildImageGenerationProviderRequestLog(
  task: ClaimedTaskExecutionPayload,
  tagged: TaggedImageTaskPayload,
) {
  if (tagged.operation !== "generate") {
    return null;
  }

  const payload = tagged.payload;
  return {
    taskId: task.id,
    provider: task.provider,
    providerModel: task.providerModel,
    operation: tagged.operation,
    model: payload.model,
    prompt: payload.prompt,
    negativePrompt: payload.negativePrompt ?? null,
    aspectRatio: payload.aspectRatio,
    imageSize: payload.imageSize,
    quality: payload.quality ?? null,
    width: payload.width ?? null,
    height: payload.height ?? null,
    numberOfImages: payload.numberOfImages ?? 1,
    referenceImageCount: payload.referenceImages?.length ?? 0,
    referenceImages: (payload.referenceImages ?? []).map(summarizeReferenceImageForLog),
    moodboard: tagged.metadata?.moodboard ?? null,
  };
}

export function logImageGenerationProviderRequest(
  task: ClaimedTaskExecutionPayload,
  tagged: TaggedImageTaskPayload,
  logger: Pick<Console, "log">,
) {
  const payload = buildImageGenerationProviderRequestLog(task, tagged);
  if (!payload) return;

  logger.log("[Worker] Image generation provider request", payload);
}
