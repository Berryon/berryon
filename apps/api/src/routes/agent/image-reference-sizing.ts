import {
  type AIModel,
  type AspectRatio,
  aspectRatioSchema,
  getGptImage2ReferenceDimensions,
  getImageModelConfig,
  imageSizeSchema,
} from "@repo/shared";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import {
  assertMediaResourceAccess,
  readVerifiedImageDimensions,
} from "../../lib/media-resource-access";
import { getAgentImageSizes } from "./generation-defaults";
import { type AgentReferenceCandidate, availableImageReferences } from "./prompt-messages";
import type { EmitActionContext } from "./tool-execution";

export interface VerifiedImageDimensions {
  width: number;
  height: number;
}

export function resolveImageReference(referenceId: unknown, ctx: EmitActionContext) {
  const reference = availableImageReferences(ctx).find((item) => item.id === referenceId);
  if (!reference) {
    throw new GenerationTaskSubmissionError(
      "Unknown referenceId. Choose an exact catalog or current canvas image ID.",
      400,
      "MODEL_REFERENCE_NOT_FOUND",
    );
  }
  return reference;
}

/** Only resource-authorized pixel reads enter this run's cache; canvas metadata is advisory. */
export async function readAgentReferenceDimensions(
  reference: AgentReferenceCandidate,
  ctx: EmitActionContext,
): Promise<VerifiedImageDimensions> {
  ctx.abortSignal?.throwIfAborted();
  await assertMediaResourceAccess(ctx.userId, [reference.url]);
  ctx.abortSignal?.throwIfAborted();
  ctx.verifiedImageDimensions ??= new Map();
  const cache = ctx.verifiedImageDimensions;
  const key = JSON.stringify([ctx.userId, reference.id, reference.url]);
  const cached = cache.get(key);
  if (cached) return cached;
  const dimensions = await readVerifiedImageDimensions(reference.url);
  ctx.abortSignal?.throwIfAborted();
  cache.set(key, dimensions);
  return dimensions;
}

export function resolveReferenceImageSize(modelId: AIModel, requestedSize: unknown) {
  const supportedSizes = getAgentImageSizes(modelId);
  const defaultSize = supportedSizes.includes("1K") ? "1K" : supportedSizes[0]!;
  const parsed = imageSizeSchema.safeParse(requestedSize ?? defaultSize);
  if (!parsed.success || !supportedSizes.includes(parsed.data)) {
    throw new GenerationTaskSubmissionError(
      `Unsupported imageSize. Choose one of: ${supportedSizes.join(", ")}.`,
      400,
      "MODEL_IMAGE_SIZE_UNSUPPORTED",
      { modelId, supportedSizes },
    );
  }
  return parsed.data;
}

function ratioValue(value: AspectRatio): number {
  const [width, height] = value.split(":").map(Number);
  return width / height;
}

/** Use the same deterministic compatibility calculation for inspection and edit submission. */
export function getReferenceImageSizing(
  modelId: AIModel,
  imageSize: ReturnType<typeof resolveReferenceImageSize>,
  source: VerifiedImageDimensions,
) {
  const model = getImageModelConfig(modelId);
  const ratio = source.width / source.height;
  const dimensions = model.supportsCustomDimensions
    ? getGptImage2ReferenceDimensions(source.width, source.height, imageSize)
    : undefined;
  const outputRatio = dimensions ? dimensions.width / dimensions.height : ratio;
  const candidates = model.supportsCustomDimensions
    ? aspectRatioSchema.options.filter(
        (value) => value !== "auto" && Math.max(ratioValue(value), 1 / ratioValue(value)) <= 3,
      )
    : model.supportedAspectRatios.filter((value) => value !== "auto");
  const aspectRatio = candidates.reduce((best, candidate) =>
    Math.abs(Math.log(ratioValue(candidate) / outputRatio)) <
    Math.abs(Math.log(ratioValue(best) / outputRatio))
      ? candidate
      : best,
  );
  const suggestedRatio = dimensions ? outputRatio : ratioValue(aspectRatio);
  return {
    suggestedParameters: { modelId, imageSize, aspectRatio, ...dimensions },
    exactRatio: dimensions
      ? dimensions.width * source.height === dimensions.height * source.width
      : suggestedRatio === ratio,
    ratioErrorPercent: Math.abs(suggestedRatio / ratio - 1) * 100,
    ...(dimensions ? { outputPixels: dimensions.width * dimensions.height } : {}),
  };
}
