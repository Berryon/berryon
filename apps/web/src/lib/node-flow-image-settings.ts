import {
  getImageModelConfig,
  type NodeFlowImageDraft,
  type NodeFlowNode,
  nanoBanana3RequestIssue,
  nodeFlowImageDraftSchema,
  quoteImageMicroUsd,
  resolveImageOutputCount,
  validateGptImage2Dimensions,
} from "@repo/shared";
import { env } from "@/env";

const LEGACY_IMAGE_SETTINGS: NodeFlowImageDraft = {
  model: "gpt-image-2.5-flare",
  imageSize: "1K",
  aspectRatio: "16:9",
  quality: "medium",
  width: 1536,
  height: 864,
};

export function getNodeFlowImageDraftSettings(node: Pick<NodeFlowNode, "draft">) {
  return node.draft.image ?? { ...LEGACY_IMAGE_SETTINGS };
}

const RATIO_SIZES: Partial<
  Record<NodeFlowImageDraft["aspectRatio"], { width: number; height: number }>
> = {
  "1:1": { width: 250, height: 250 },
  "4:3": { width: 333, height: 250 },
  "3:4": { width: 250, height: 333 },
  "16:9": { width: 444, height: 250 },
  "9:16": { width: 250, height: 444 },
  "3:2": { width: 375, height: 250 },
  "2:3": { width: 250, height: 375 },
  "21:9": { width: 583, height: 250 },
};

export function getNodeFlowImageRatioSize(ratio: NodeFlowImageDraft["aspectRatio"]) {
  const size = RATIO_SIZES[ratio];
  return size ? { ...size } : undefined;
}

/** True when the node's stored image settings resolve to a valid generation request. */
export function isNodeFlowImageGenerationValid(node: Pick<NodeFlowNode, "draft">): boolean {
  try {
    resolveNodeFlowImageGeneration(node, 0);
    return true;
  } catch {
    return false;
  }
}

export function uniqueNodeFlowImageReferenceUrls(urls: readonly string[]): string[] {
  return [...new Set(urls)];
}

export function resolveNodeFlowImageGeneration(
  node: Pick<NodeFlowNode, "draft">,
  referenceImageCount: number,
) {
  const parsed = nodeFlowImageDraftSchema.safeParse(getNodeFlowImageDraftSettings(node));
  const invalid = () => new Error("invalidImageParameters");
  if (
    !parsed.success ||
    !Number.isInteger(node.draft.count) ||
    node.draft.count < 1 ||
    node.draft.count > 4 ||
    !Number.isInteger(referenceImageCount) ||
    referenceImageCount < 0
  )
    throw invalid();

  const settings = parsed.data;
  const model = getImageModelConfig(settings.model);
  // The image request schema caps references at 14 even for a provider that accepts more.
  const maxReferenceImages = Math.min(model.maxReferenceImages ?? 14, 14);
  if (referenceImageCount > maxReferenceImages) throw new Error("tooManyInputs");
  const numberOfImages = resolveImageOutputCount(model, node.draft.count);
  if (
    numberOfImages > model.maxImages ||
    (!model.supportsN && !model.fixedOutputCount && numberOfImages !== 1) ||
    !model.supportedSizes.includes(settings.imageSize) ||
    (!model.supportsCustomDimensions &&
      !model.supportedAspectRatios.includes(settings.aspectRatio)) ||
    !!model.supportsQuality !== (settings.quality !== undefined)
  )
    throw invalid();

  const hasDimensions = settings.width !== undefined || settings.height !== undefined;
  if (model.supportsCustomDimensions) {
    if (settings.aspectRatio === "auto") {
      if (hasDimensions) throw invalid();
    } else if (
      settings.width === undefined ||
      settings.height === undefined ||
      validateGptImage2Dimensions(settings.width, settings.height)
    )
      throw invalid();
  } else if (hasDimensions) throw invalid();

  const options = settings.midjourneyOptions;
  const supportsMidjourney =
    model.supportsHd || model.supportsRaw || model.supportsReferenceStrength;
  if (options && !supportsMidjourney) throw invalid();
  if (
    (options?.hd && !model.supportsHd) ||
    (options?.raw && !model.supportsRaw) ||
    (options && !model.supportsReferenceStrength && options.referenceStrength !== 1) ||
    (supportsMidjourney && Boolean(options?.hd) !== (settings.imageSize === "2K"))
  )
    throw invalid();

  const input = { ...settings, numberOfImages };
  // Model-specific request rules the API enforces (Nano Banana 3 8K is one image per request).
  if (nanoBanana3RequestIssue(input)) throw invalid();
  const microUsd = env.VITE_SELF_HOST_MODE
    ? 0
    : quoteImageMicroUsd({
        modelId: input.model,
        imageSize: input.imageSize,
        numberOfImages: input.numberOfImages,
        quality: input.quality,
        aspectRatio: input.aspectRatio,
        width: input.width,
        height: input.height,
        referenceImageCount,
      }).microUsd;
  return { input, microUsd, maxReferenceImages };
}
