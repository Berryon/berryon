import {
  extractImageTaskPayload,
  extractVideoEditTaskPayload,
  extractVideoTaskPayload,
} from "@repo/shared";
import type { generationTasks } from "../db/schema";
import { videoImageInputs, videoMediaInputs } from "./generation-input-staging";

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
  imageInputs?: readonly string[];
} {
  if (task.type === "video_generate") {
    const request = extractVideoTaskPayload(task.requestPayload).payload;
    return {
      taskType: "video_generate",
      mediaInputs: videoMediaInputs(request),
      imageInputs: videoImageInputs(request),
    };
  }
  if (task.type === "video_edit") {
    const request = extractVideoEditTaskPayload(task.requestPayload).payload;
    return {
      taskType: "video_edit",
      mediaInputs: [request.videoUrl, ...(request.referenceImages ?? [])],
      imageInputs: request.referenceImages ?? [],
    };
  }

  const tagged = extractImageTaskPayload(task.requestPayload);
  if (tagged.operation === "generate") {
    return {
      taskType: "image_generate",
      referenceImages: tagged.payload.referenceImages,
      mediaInputs: tagged.payload.referenceImages,
      imageInputs: tagged.payload.referenceImages,
    };
  }
  if (tagged.operation === "inpaint") {
    const imageInputs = [
      tagged.payload.imageData,
      tagged.payload.maskData,
      ...(tagged.payload.referenceImages ?? []),
    ];
    return { taskType: "image_inpaint", mediaInputs: imageInputs, imageInputs };
  }
  if (tagged.operation === "decompose") {
    const imageInputs = [tagged.payload.imageUrl];
    return { taskType: "image_decompose", mediaInputs: imageInputs, imageInputs };
  }
  const imageInputs = [tagged.payload.imageData];
  const taskType = {
    upscale: "image_upscale",
    bg_remove: "image_background_remove",
    vectorize: "image_vectorize",
    angle: "image_angle",
    expand: "image_expand",
  }[tagged.operation];
  return { taskType, mediaInputs: imageInputs, imageInputs };
}

export function guidingImageReferences(task: TaskMediaInputSource): readonly string[] {
  if (task.type !== "image_generate") return getRetryCapability(task).imageInputs ?? [];
  const tagged = extractImageTaskPayload(task.requestPayload);
  if (tagged.operation !== "generate" && tagged.operation !== "inpaint") return [];
  const excluded = new Set<string | undefined>([tagged.metadata?.exactLogo?.logoUrl]);
  if (tagged.operation === "inpaint")
    excluded.add(tagged.payload.imageData).add(tagged.payload.maskData);
  return (tagged.payload.referenceImages ?? []).filter((url) => !excluded.has(url));
}

/** Provider capability counts exclude overlays. Permission and moderation include them. */
export function taskResourceReferences(task: TaskMediaInputSource): readonly string[] {
  const references = getRetryCapability(task).mediaInputs ?? [];
  if (task.type !== "image_generate") return references;
  const logo = extractImageTaskPayload(task.requestPayload).metadata?.exactLogo;
  return logo ? [...references, logo.logoUrl] : references;
}

export function taskImageResourceReferences(task: TaskMediaInputSource): readonly string[] {
  const references = getRetryCapability(task).imageInputs ?? [];
  const { metadata } =
    task.type === "video_generate"
      ? extractVideoTaskPayload(task.requestPayload)
      : task.type === "video_edit"
        ? extractVideoEditTaskPayload(task.requestPayload)
        : extractImageTaskPayload(task.requestPayload);
  if (!metadata) return references;
  return [
    ...references,
    ...(metadata.exactLogo ? [metadata.exactLogo.logoUrl] : []),
    ...(metadata.moodboard?.sourceReferenceImages ?? []),
    ...(metadata.moodboard?.appliedReferenceImages ?? []),
  ];
}
