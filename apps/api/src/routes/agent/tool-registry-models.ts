import {
  getAvailableVideoModels,
  IMAGE_MODEL_LIST,
  isCatalogVideoModelId,
  isHappyWanModel,
  MAGI_2_MODEL_ID,
} from "@repo/shared";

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
    "Create a new AI image or revise the pixels of referenced images, then place the result on the canvas.",
    "Use only when the user wants a new visual output or a pixel-level image revision.",
    "Do not use for image analysis, design discussion, selecting or moving whole canvas shapes, or editing standalone text notes.",
    "Reference images are opt-in: choose exact catalog IDs or current canvas image shape IDs only when the user intends to use them; omit referenceIds for an independent image.",
    "For a new design using a supplied artwork, product or logo as a supporting reference, explicitly set baseReferenceId to null. For an edit, set it to the exact image ID. Do not omit this distinction when using references from an earlier turn.",
    "This is a paid asynchronous submission and is not safe to retry automatically after an uncertain result.",
    "kling-v4-long-image is Kling Image 4.0 Long Image, a single tall product-detail or webpage image, not Kling video. It requires longImageSkill ecommerce or webpage, imageSize 1K or 2K, numberOfImages 1, and no aspect ratio, width, height, or watermark. Ecommerce requires 1-3 referenceIds and longImageLength short, medium, or long. Webpage omits length; zero references, or at most two with the first as style and the second as subject unless longImageWebpageRole selects the single reference role.",
    "nano-banana-3 supports 1K, 2K, 4K, and 8K output, all 14 aspect ratios including 1:4, 4:1, 1:8, and 8:1, up to 14 referenceIds, and native RGBA transparency via background: transparent (numberOfImages must be 1 at 8K).",
    `Supported image model IDs: ${IMAGE_MODEL_LIST.map((model) => model.id).join(", ")}.`,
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
    ...getAvailableVideoModels().map((model) => {
      if (isCatalogVideoModelId(model.id)) {
        return `${model.id}: durations ${model.supportedDurations.join("/")} seconds; name ${model.name}; text-to-video only; aspect ratios ${model.supportedAspectRatios.join(", ")}; resolutions ${model.supportedResolutions?.join(", ") ?? "720p"}; max ${model.maxReferenceImages ?? 0} reference images; native audio toggle.`;
      }
      return model.id === MAGI_2_MODEL_ID
        ? `${model.id}: durations ${model.supportedDurations.join("/")} seconds; text and reference aspect ratios 16:9, 9:16, 1:1, 4:3, 3:4, 21:9; image-to-video uses auto or those ratios except 21:9; 1080p only; max 10 reference images, 5 reference videos, and 5 reference audio clips; audio can be turned off at the same price. Do not offer video editing, extension, or intermediate keyframes.`
        : isHappyWanModel(model.id)
          ? `${model.id}: durations ${model.supportedDurations.join("/")} seconds; aspect ratios auto (adaptive), 16:9, 9:16, 1:1, 4:3, 3:4, 21:9; resolutions 480p, 720p, 1080p; native audio toggle; supports first/last frames and multimodal references (up to 50 images, 10 videos, 10 audio clips).`
          : `${model.id}: durations ${model.supportedDurations.join("/")} seconds; aspect ratios ${model.supportedAspectRatios.join(", ")}; max ${model.maxReferenceImages ?? 1} reference images.`;
    }),
  ].join(" ");
}

export const imageAspectRatios = collectImageAspectRatios();
