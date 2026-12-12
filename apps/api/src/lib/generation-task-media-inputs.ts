import {
  extractImageTaskPayload,
  extractVideoEditTaskPayload,
  extractVideoTaskPayload,
} from "@repo/shared";
import type { generationTasks } from "../db/schema";

export type TaskMediaInputSource = Pick<
  typeof generationTasks.$inferSelect,
  "providerModel" | "requestPayload" | "type"
>;

/**
 * Media inputs per task type. Shared by the submission path (to moderate reference images) and the
 * retry path (to re-check and re-authorise the same inputs), so the two mappings cannot drift apart.
 */
export function getRetryCapability(task: TaskMediaInputSource): {
  taskType: string;
  referenceImages?: readonly string[];
  mediaInputs?: readonly string[];
} {
  if (task.type === "video_generate") {
    const request = extractVideoTaskPayload(task.requestPayload).payload;
    return {
      taskType: "video_generate",
      mediaInputs: [
        ...(request.referenceImages ?? []),
        ...(request.startImage === undefined ? [] : [request.startImage]),
        ...(request.endImage === undefined ? [] : [request.endImage]),
      ],
    };
  }
  if (task.type === "video_edit") {
    const request = extractVideoEditTaskPayload(task.requestPayload).payload;
    return {
      taskType: "video_edit",
      mediaInputs: [request.videoUrl, ...(request.referenceImages ?? [])],
    };
  }

  const tagged = extractImageTaskPayload(task.requestPayload);
  if (tagged.operation === "generate") {
    return {
      taskType: "image_generate",
      referenceImages: tagged.payload.referenceImages,
      mediaInputs: tagged.payload.referenceImages,
    };
  }
  if (tagged.operation === "inpaint") {
    return {
      taskType: "image_inpaint",
      mediaInputs: [
        tagged.payload.imageData,
        tagged.payload.maskData,
        ...(tagged.payload.referenceImages ?? []),
      ],
    };
  }
  if (tagged.operation === "upscale") {
    return { taskType: "image_upscale", mediaInputs: [tagged.payload.imageData] };
  }
  if (tagged.operation === "bg_remove") {
    return { taskType: "image_background_remove", mediaInputs: [tagged.payload.imageData] };
  }
  if (tagged.operation === "vectorize") {
    return { taskType: "image_vectorize", mediaInputs: [tagged.payload.imageData] };
  }
  if (tagged.operation === "decompose") {
    return { taskType: "image_decompose", mediaInputs: [tagged.payload.imageUrl] };
  }
  return { taskType: "image_expand", mediaInputs: [tagged.payload.imageData] };
}

/** Provider capability counts exclude overlays. Permission and moderation include them. */
export function taskResourceReferences(task: TaskMediaInputSource): readonly string[] {
  const references = getRetryCapability(task).mediaInputs ?? [];
  if (task.type !== "image_generate") return references;
  const logo = extractImageTaskPayload(task.requestPayload).metadata?.exactLogo;
  return logo ? [...references, logo.logoUrl] : references;
}
