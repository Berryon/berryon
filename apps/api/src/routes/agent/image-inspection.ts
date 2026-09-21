import {
  type AspectRatio,
  aiModelSchema,
  aspectRatioSchema,
  getGptImage2ReferenceDimensions,
  getImageModelConfig,
  type ImageSize,
  imageSizeSchema,
} from "@repo/shared";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import {
  assertMediaResourceAccess,
  readVerifiedImageDimensions,
} from "../../lib/media-resource-access";
import { getAgentImageSizes } from "./generation-defaults";
import { resolveAgentImageModel } from "./generation-model-preferences";
import { getProductSkillDefinition } from "./skill-registry";
import type { AgentToolHandler } from "./tool-execution";

function ratioValue(value: AspectRatio): number {
  const [width, height] = value.split(":").map(Number);
  return width / height;
}

function nearestAspectRatio(ratio: number, candidates: readonly AspectRatio[]): AspectRatio {
  const fixed = candidates.filter((candidate) => candidate !== "auto");
  return fixed.reduce((best, candidate) =>
    Math.abs(Math.log(ratioValue(candidate) / ratio)) < Math.abs(Math.log(ratioValue(best) / ratio))
      ? candidate
      : best,
  );
}

export const handleInspectImage: AgentToolHandler = async (tool, _stream, ctx) => {
  try {
    const reference = ctx.referenceCatalog?.find((item) => item.id === tool.input.referenceId);
    if (!reference) {
      throw new GenerationTaskSubmissionError(
        "Unknown referenceId. Choose an image ID from the available reference catalog.",
        400,
        "MODEL_REFERENCE_NOT_FOUND",
      );
    }
    const effectId = tool.input.effectSkillId ?? ctx.selectedSkill?.id;
    let effect = ctx.selectedSkill;
    if (!effect && typeof effectId === "string") {
      effect = getProductSkillDefinition(effectId);
    }
    if (effectId !== undefined && (!effect || effect.id !== effectId)) {
      throw new GenerationTaskSubmissionError(
        "Choose a valid effect Skill before inspecting its image capabilities.",
        400,
        "INVALID_EFFECT_SKILL_INPUT",
      );
    }
    const modelId = effect
      ? aiModelSchema.parse(effect.recipe.model)
      : resolveAgentImageModel(tool.input.modelId, ctx.generationOverrides);
    const model = getImageModelConfig(modelId);
    const supportedSizes = getAgentImageSizes(modelId);
    const requestedSize = imageSizeSchema.safeParse(tool.input.imageSize);
    let imageSize: ImageSize = supportedSizes.includes("1K") ? "1K" : supportedSizes[0]!;
    if (tool.input.imageSize !== undefined) {
      if (!requestedSize.success || !supportedSizes.includes(requestedSize.data)) {
        throw new GenerationTaskSubmissionError(
          `Unsupported imageSize. Choose one of: ${supportedSizes.join(", ")}.`,
          400,
          "MODEL_IMAGE_SIZE_UNSUPPORTED",
          { modelId, supportedSizes },
        );
      }
      imageSize = requestedSize.data;
    }
    await assertMediaResourceAccess(ctx.userId, [reference.url]);
    const { width, height } = await readVerifiedImageDimensions(reference.url);
    const ratio = width / height;
    const dimensions = model.supportsCustomDimensions
      ? getGptImage2ReferenceDimensions(width, height, imageSize)
      : undefined;
    const outputRatio = dimensions ? dimensions.width / dimensions.height : ratio;
    const fixedRatios = model.supportsCustomDimensions
      ? aspectRatioSchema.options.filter(
          (value) => value !== "auto" && Math.max(ratioValue(value), 1 / ratioValue(value)) <= 3,
        )
      : model.supportedAspectRatios;
    const aspectRatio = nearestAspectRatio(outputRatio, fixedRatios);
    const suggestedRatio = dimensions ? outputRatio : ratioValue(aspectRatio);
    const ratioErrorPercent = Math.abs(suggestedRatio / ratio - 1) * 100;
    const result = {
      referenceId: reference.id,
      width,
      height,
      ratio,
      model: {
        modelId,
        supportsCustomDimensions: Boolean(model.supportsCustomDimensions),
        supportedSizes,
        ...(model.supportsCustomDimensions
          ? {
              limits: {
                multipleOf: 16,
                maxEdge: 3840,
                minPixels: 655360,
                maxPixels: 8294400,
                maxAspectRatio: 3,
              },
            }
          : { supportedAspectRatios: model.supportedAspectRatios }),
      },
      suggestedParameters: { modelId, imageSize, aspectRatio, ...dimensions },
      exactRatio: dimensions
        ? dimensions.width * height === dimensions.height * width
        : suggestedRatio === ratio,
      ratioErrorPercent,
      ...(dimensions ? { outputPixels: dimensions.width * dimensions.height } : {}),
      notice:
        "These are image facts and advisory output dimensions, not an instruction to use this image as the edit subject. Choose the subject and references from the user's message. Copy suggested parameters only when preserving this image's ratio is intended. Custom width/height determine the output ratio; aspectRatio is the closest compatible preset. If exact preservation is impossible, the suggested ratio is approximate.",
    };
    ctx.toolResultTexts.push({ toolCallId: tool.toolUseId, text: JSON.stringify(result) });
    return { status: "success", resultSummary: result };
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : "Image inspection failed";
    const errorCode =
      cause instanceof GenerationTaskSubmissionError ? cause.code : "IMAGE_INSPECTION_FAILED";
    const errorDetails = cause instanceof GenerationTaskSubmissionError ? cause.details : undefined;
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: JSON.stringify({ error, errorCode, ...errorDetails }),
    });
    return { status: "error", error, errorCode, errorDetails };
  }
};
