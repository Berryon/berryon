import { getImageModelConfig } from "@repo/shared";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { getAgentImageSizes } from "./generation-defaults";
import { resolveAgentImageModel } from "./generation-model-preferences";
import { measureReference, regionSchema } from "./image-measurement";
import {
  getReferenceImageSizing,
  readAgentReferenceDimensions,
  resolveImageReference,
  resolveReferenceImageSize,
} from "./image-reference-sizing";
import { getProductSkillDefinition } from "./skill-registry";
import type { AgentToolHandler } from "./tool-execution";

export const handleInspectImage: AgentToolHandler = async (tool, _stream, ctx) => {
  try {
    const reference = resolveImageReference(tool.input.referenceId, ctx);
    const effectId = tool.input.effectSkillId ?? ctx.selectedSkill?.id;
    let definition = ctx.selectedSkill;
    if (!definition && typeof effectId === "string") {
      definition = getProductSkillDefinition(effectId);
    }
    const effect = definition?.category === "style" ? definition : undefined;
    if (effectId !== undefined && (!effect || effect.id !== effectId)) {
      throw new GenerationTaskSubmissionError(
        "Choose a valid effect Skill before inspecting its image capabilities.",
        400,
        "INVALID_EFFECT_SKILL_INPUT",
      );
    }
    const modelId = effect
      ? effect.slots[0].generation.model
      : resolveAgentImageModel(tool.input.modelId, ctx.generationOverrides);
    const model = getImageModelConfig(modelId);
    const supportedSizes = getAgentImageSizes(modelId);
    const imageSize = resolveReferenceImageSize(modelId, tool.input.imageSize);
    const region = regionSchema.optional().parse(tool.input.region);
    const measurement =
      tool.input.measureColors === true || region
        ? await measureReference(ctx.userId, reference.url, region, ctx.abortSignal)
        : undefined;
    const { width, height } = measurement ?? (await readAgentReferenceDimensions(reference, ctx));
    const ratio = width / height;
    const sizing = getReferenceImageSizing(modelId, imageSize, { width, height });
    const result = {
      ...measurement,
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
      ...sizing,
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
