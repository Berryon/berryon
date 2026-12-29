import {
  getAvailableVideoModels,
  IMAGE_MODEL_LIST,
  isCatalogVideoModelId,
  isGenerationModelPaused,
  isHappyWanModel,
  MAGI_2_MODEL_ID,
} from "@repo/shared";
import { desktopRoute, isDesktopCloud } from "../../lib/desktop-cloud-session";
import { isDesktopMode } from "../../lib/desktop-security";
import { supportsDesktopModel } from "../../lib/image-provider-routing";

export function offeredModel(model: { id: string; provider: string }) {
  if (!isDesktopMode()) return true;
  if (!isDesktopCloud()) {
    const providers = desktopRoute().mediaProviders;
    return providers ? supportsDesktopModel(model.id, providers) : !isCatalogVideoModelId(model.id);
  }
  return !isGenerationModelPaused({
    modelId: model.id,
    providerModel: model.id,
    provider: model.provider,
  });
}
function collectImageAspectRatios(): string[] {
  const set = new Set<string>();
  for (const model of IMAGE_MODEL_LIST) {
    for (const ratio of model.supportedAspectRatios) {
      if (ratio !== "auto") set.add(ratio);
    }
  }
  return [...set];
}

export function buildImageDescription(): string {
  return [
    "Generate or edit an AI image on the canvas (paid async task; do not auto-retry on uncertain result).",
    "Use only for visual outputs or pixel edits, not analysis, discussion, layout, or text notes.",
    "Opt-in refs: pass exact catalog IDs or current canvas image shape IDs; omit referenceIds for independent generation.",
    "Set baseReferenceId: null for new designs using supporting refs; set exact image ID for edits.",
    "kling-v4-long-image (tall ecommerce/webpage image, not video): requires longImageSkill, imageSize 1K|2K, numberOfImages 1, no aspectRatio/width/height/watermark; ecommerce needs 1-3 referenceIds + longImageLength; webpage omits length, 0-2 refs (1 ref uses longImageWebpageRole; 2 refs = style, subject).",
    "muse-image-2: 1K/2K, one image, up to 10 references, no quality parameter.",
    "flux-3.1-image: 1K/2K/4K, one image, up to 10 references, no quality parameter.",
    "flux-3.1-image-fast: 1K/2K/4K, one image, up to 10 references, no quality parameter.",
    "nano-banana-3: 1K-8K (numberOfImages 1 at 8K), 14 ratios incl. 1:4/4:1/1:8/8:1, <=14 refs, background: transparent for RGBA.",
    `Models: ${IMAGE_MODEL_LIST.filter(offeredModel)
      .map((model) => model.id)
      .join(", ")}.`,
  ].join(" ");
}

export function buildVideoDescription(): string {
  return [
    "Create an AI video or animate referenced visual material, then place the result on the canvas.",
    "Use only when the user wants a new video, animation, or motion output.",
    "Do not use for video analysis, motion advice, still-image generation, or moving whole canvas shapes.",
    "Reference images are opt-in: choose exact catalog IDs or current canvas image shape IDs only when the user intends to use them; omit referenceIds for an independent video.",
    "This is a paid asynchronous submission and is not safe to retry automatically after an uncertain result.",
    "Model capabilities (not permission to select models outside the user's allowed models):",
    ...getAvailableVideoModels()
      .filter(offeredModel)
      .map((model) => {
        if (isCatalogVideoModelId(model.id)) {
          return `${model.id}: durations ${model.supportedDurations.join("/")} seconds; name ${model.name}; text-to-video only; aspect ratios ${model.supportedAspectRatios.join(", ")}; resolutions ${model.supportedResolutions?.join(", ") ?? "720p"}; max ${model.maxReferenceImages ?? 0} reference images; native audio toggle.`;
        }
        if (model.id === "pixverse-v7")
          return `${model.id}: durations ${model.supportedDurations.join("/")} seconds; aspect ratios ${model.supportedAspectRatios.join(", ")}; auto only for references; resolutions 480p, 720p, 1080p, 2k; audio toggle; first frame or up to 30 reference images (@Image1, @Image2). No last frame or reference clips.`;
        return model.id === MAGI_2_MODEL_ID
          ? `${model.id}: durations ${model.supportedDurations.join("/")} seconds; text and reference aspect ratios 16:9, 9:16, 1:1, 4:3, 3:4, 21:9; image-to-video uses auto or those ratios except 21:9; 1080p only; max 10 reference images, 5 reference videos, and 5 reference audio clips; audio can be turned off at the same price. Do not offer video editing, extension, or intermediate keyframes.`
          : isHappyWanModel(model.id)
            ? `${model.id}: durations ${model.supportedDurations.join("/")} seconds; aspect ratios auto (adaptive), 16:9, 9:16, 1:1, 4:3, 3:4, 21:9; resolutions 480p, 720p, 1080p; native audio toggle; supports first/last frames and multimodal references (up to 50 images, 10 videos, 10 audio clips).`
            : `${model.id}: durations ${model.supportedDurations.join("/")} seconds; aspect ratios ${model.supportedAspectRatios.join(", ")}; max ${model.maxReferenceImages ?? 1} reference images.`;
      }),
  ].join(" ");
}

export const imageAspectRatios = collectImageAspectRatios();
