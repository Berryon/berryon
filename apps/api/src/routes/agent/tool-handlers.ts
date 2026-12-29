import { randomUUID } from "node:crypto";
import {
  ERROR_CODES,
  type GenerationTaskMetadata,
  type GenerationTaskSubmittedAction,
  type GenerationTaskSummary,
  getImageModelConfig,
  KLING_V4_LONG_IMAGE_MODEL_ID,
  mediaKeyFromUrl,
  type VideoAspectRatio,
  type VideoResolution,
  validateSkillInputs,
} from "@repo/shared";
import { resolveApiVideoModelConfig } from "../../lib/catalog-video-model";
import { composeExistingImage } from "../../lib/compose-existing-image";
import {
  compileGenerationContext,
  stripEmbeddedImageData,
} from "../../lib/generation-context-compiler";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { appLogger } from "../../lib/logger";
import { refreshPricingTariffsIfStale } from "../../lib/pricing-tariffs-loader";
import {
  briaDecompositionInformation,
  briaDecompositionQuestion,
  decompositionModeQuestion,
  decompositionOutcome,
  gridSplitDirections,
} from "./decompose-intent";
import { briaDecompositionUnavailable } from "./decomposition-availability";
import { prepareExactLogo } from "./exact-logo";
import { resolveAgentImageModel, resolveAgentVideoModel } from "./generation-model-preferences";
import { resolveAgentImageParameters } from "./generation-parameters";
import { verifyImageEditBeforeSubmit } from "./image-edit-target";
import {
  getReferenceImageSizing,
  readAgentReferenceDimensions,
  resolveImageReference,
  resolveReferenceImageSize,
} from "./image-reference-sizing";
import { agentKlingLongImageOptions } from "./kling-long-image";
import { appendPinnedEditLocations, pinsForEdit } from "./pin-prompt";
import { availableImageReferences, resolveSelectedReferenceImages } from "./prompt-messages";
import { usesChineseCopy } from "./response-language";
import { recordAgentSkillUsage } from "./skill-history";
import { resolveImageEffect } from "./skill-registry";
import type { AgentToolHandler, EmitActionContext, SSEStream } from "./tool-execution";
import { emitActionStatus, emitCanvasAction } from "./tool-handler-events";

function buildAgentTaskMetadata(
  metadata: GenerationTaskMetadata | undefined,
  ctx: Parameters<AgentToolHandler>[2],
  toolCallId: string,
  toolName: string,
  artifact?: GenerationTaskMetadata["agentArtifact"],
): GenerationTaskMetadata {
  return {
    ...metadata,
    agent: { runId: ctx.runId, toolCallId, toolName },
    ...(artifact ? { agentArtifact: artifact } : {}),
  };
}

// Once the task is durable, an SSE failure must not be reported to the model as a
// submission failure. History and reconciliation still need the original receipt.
async function publishSubmission(
  ctx: Parameters<AgentToolHandler>[2],
  stream: SSEStream,
  toolName: string,
  label: string,
  action: GenerationTaskSubmittedAction,
) {
  try {
    await ctx.beforeGenerationReceipt?.();
    await emitActionStatus(stream, toolName, label, "pending", { taskId: action.taskId });
    await stream.writeSSE({ event: "action", data: JSON.stringify(action) });
  } catch {
    appLogger.warn(
      { taskId: action.taskId },
      "Agent generation submitted but receipt stream failed",
    );
  }
}

async function requireAgentGenerationClearance(
  tool: Parameters<AgentToolHandler>[0],
  stream: SSEStream,
  ctx: Parameters<AgentToolHandler>[2],
  label: string,
) {
  if (!ctx.ensureGenerationClearance) return null;

  const clearanceStartedAt = performance.now();
  let allowed = false;
  try {
    allowed = await ctx.ensureGenerationClearance(
      () =>
        stream.writeSSE({
          event: "generation_clearance_required",
          data: JSON.stringify({ toolName: tool.name }),
        }),
      () =>
        stream.writeSSE({
          event: "heartbeat",
          data: "{}",
        }),
    );
  } finally {
    ctx.clearanceWaitByToolCallId?.set(
      tool.toolUseId,
      Math.max(0, performance.now() - clearanceStartedAt),
    );
  }
  if (allowed) return null;

  const interrupted = ctx.abortSignal?.aborted;
  let error = interrupted
    ? "Generation verification interrupted"
    : "Generation verification timed out";
  if (usesChineseCopy({ responseLanguage: ctx.responseLanguage, text: ctx.userMessage }))
    error = interrupted ? "生成验证已中断，请重试。" : "生成验证已超时，请重试。";
  await emitActionStatus(stream, tool.name, label, "error", {
    error,
    errorCode: ERROR_CODES.GENERATION_CLEARANCE_REQUIRED,
  });
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `[${tool.name}] Error: ${error}`,
  });
  return {
    status: "error" as const,
    error,
    errorCode: ERROR_CODES.GENERATION_CLEARANCE_REQUIRED,
  };
}

function rejectVideoParameter(
  modelId: string,
  field: string,
  message: string,
  supported?: readonly unknown[],
): never {
  throw new GenerationTaskSubmissionError(message, 400, "INVALID_VIDEO_PARAMETERS", {
    model: modelId,
    field,
    ...(supported ? { supported } : {}),
  });
}

function assertReferenceLimit(count: number, limit: number, modelName: string) {
  if (count > limit) {
    throw new GenerationTaskSubmissionError(
      `Model ${modelName} supports at most ${limit} reference images`,
      400,
      "MODEL_REFERENCE_LIMIT_EXCEEDED",
    );
  }
}

export const handleGenerateImage: AgentToolHandler = async (tool, stream, ctx) => {
  const instruction = ctx.currentEditRequest ?? ctx.userMessage;
  const binding =
    ctx.imageEditBinding?.toolCallId === tool.toolUseId ? ctx.imageEditBinding : undefined;
  const editBase = binding?.supportingOnly ? undefined : binding?.candidates[0];
  const selectedReferences = resolveSelectedReferenceImages(
    tool.input.referenceIds,
    availableImageReferences(ctx),
  );
  if (selectedReferences.unknownIds.length > 0) {
    return rejectUnknownReferences(
      tool,
      stream,
      ctx,
      selectedReferences.unknownIds,
      "图片生成失败",
    );
  }
  const effect = resolveImageEffect(ctx.selectedSkill, tool.input.effectSkillId);
  if (effect === null) {
    const error = "Choose a valid effect Skill before generating.";
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[generate_image] Error: ${error}`,
    });
    return { status: "error", error, errorCode: "INVALID_EFFECT_SKILL_INPUT" };
  }
  if (effect) {
    const seen = new Set<string>();
    selectedReferences.images = selectedReferences.images.filter((url) => {
      const key = mediaKeyFromUrl(url) ?? url;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  const slot = effect?.slots[0];
  const inputIssues =
    effect && validateSkillInputs(effect.inputs, { photo: selectedReferences.images });
  if (inputIssues?.length) {
    const roles = inputIssues.map((issue) => `${issue.role} (${issue.reason})`).join(", ");
    const error = `Invalid inputs for ${effect?.title}: ${roles}. Choose the required number of source photos.`;
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[generate_image] Error: ${error}`,
    });
    return { status: "error", error, errorCode: "INVALID_EFFECT_SKILL_INPUT" };
  }
  const clearanceError = await requireAgentGenerationClearance(tool, stream, ctx, "图片生成失败");
  if (clearanceError) return clearanceError;

  try {
    const preserveReference =
      tool.input.preserveReferenceId === undefined
        ? undefined
        : resolveImageReference(tool.input.preserveReferenceId, ctx);
    if (
      preserveReference &&
      (!Array.isArray(tool.input.referenceIds) ||
        !tool.input.referenceIds.includes(preserveReference.id))
    ) {
      throw new GenerationTaskSubmissionError(
        "Include preserveReferenceId in referenceIds before preserving its framing.",
        400,
        "MODEL_REFERENCE_NOT_FOUND",
      );
    }
    const displayPrompt = stripEmbeddedImageData(String(tool.input.prompt || "")).trim();
    let prompt = displayPrompt;
    if (effect && slot) {
      if (!ctx.selectedSkill) await recordAgentSkillUsage(ctx.runId, ctx.userId, effect);
      const trimmedPrompt = prompt.trim();
      if (selectedReferences.images.length > 0) {
        const refinement = trimmedPrompt
          ? `\n\nUser refinements (preserve the effect): ${trimmedPrompt}`
          : "";
        prompt = slot.promptTemplate + refinement;
      } else {
        const subjectLead = trimmedPrompt
          ? `Create one finished original image depicting: ${trimmedPrompt}`
          : `Create one finished original, concrete scene that showcases the ${effect.title} medium.`;
        prompt = `${subjectLead}\n\nVisual medium and craft direction (apply this exact medium and palette to the new scene above, without a reference image):\n${slot.promptTemplate}`;
      }
    }
    const model = slot
      ? slot.generation.model
      : resolveAgentImageModel(tool.input.modelId, ctx.generationOverrides);
    const modelConfig = getImageModelConfig(model);
    if (
      modelConfig.preservesReferenceDimensions &&
      preserveReference &&
      Array.isArray(tool.input.referenceIds) &&
      tool.input.referenceIds[0] !== preserveReference.id
    ) {
      throw new GenerationTaskSubmissionError(
        "Place preserveReferenceId first in referenceIds: it is the edit source; the others are supporting references.",
        400,
        "MODEL_REFERENCE_ORDER_INVALID",
      );
    }
    // Preserve Seedream references for shared validation after the idempotent replay lookup.
    const klingLongImage = model === KLING_V4_LONG_IMAGE_MODEL_ID;
    const referenceLimit =
      model === "seedream-5-pro" || model === "seedream-4.5"
        ? 14
        : klingLongImage
          ? tool.input.longImageSkill === "webpage"
            ? 2
            : 3
          : (modelConfig.maxReferenceImages ?? 14);
    const logo = await prepareExactLogo(tool.input, selectedReferences.images, ctx, binding);
    assertReferenceLimit(logo.references.length, referenceLimit, modelConfig.name);
    const editBaseUrl = editBase?.url;
    const baseInSlotOne =
      editBase && logo.referenceSources[0] === editBaseUrl ? editBase : undefined;
    if (logo.instruction) prompt += `\n\n${logo.instruction}`;
    const compiled = compileGenerationContext({
      visibleCopy: tool.input.visibleCopy as string[] | undefined,
      model,
      prompt: appendPinnedEditLocations(prompt, baseInSlotOne, pinsForEdit(ctx)),
      referenceImages: logo.references,
      brandContext: effect || klingLongImage ? undefined : ctx.brandContext,
      moodboardContext: effect || klingLongImage ? undefined : ctx.moodboardContext,
      applyMoodboardReferences: !klingLongImage,
      referenceLimit,
    });
    if (logo.exactLogo && compiled.referenceImages) {
      const logoKey = mediaKeyFromUrl(logo.exactLogo.logoUrl);
      compiled.referenceImages = compiled.referenceImages.filter(
        (url) => mediaKeyFromUrl(url) !== logoKey,
      );
    }
    const effectAspectRatio = slot?.generation.aspectRatio;
    const hasExplicitDimensions = tool.input.width !== undefined || tool.input.height !== undefined;
    const defaultAspectRatio =
      effectAspectRatio === "auto" &&
      (selectedReferences.images.length === 0 || hasExplicitDimensions)
        ? "1:1"
        : effectAspectRatio;
    let sizingInput: Record<string, unknown> = {
      ...tool.input,
      aspectRatio: tool.input.aspectRatio ?? defaultAspectRatio ?? "1:1",
    };
    const hasExplicitFraming = hasExplicitDimensions || tool.input.aspectRatio !== undefined;
    if (slot && slot.generation.framing !== "prefer-source") {
      sizingInput = {
        ...(slot.generation.framing === "source" ? tool.input : {}),
        aspectRatio: slot.generation.aspectRatio,
        imageSize: slot.generation.imageSize,
        quality: slot.generation.quality,
        numberOfImages: slot.count,
      };
    } else if (preserveReference && !hasExplicitFraming) {
      const imageSize = resolveReferenceImageSize(model, tool.input.imageSize);
      const source = await readAgentReferenceDimensions(preserveReference, ctx);
      sizingInput = {
        ...sizingInput,
        ...getReferenceImageSizing(model, imageSize, source).suggestedParameters,
      };
    }
    const imageDefaults = resolveAgentImageParameters(model, sizingInput);
    let displayAspectRatio =
      imageDefaults.width && imageDefaults.height
        ? `${imageDefaults.width}:${imageDefaults.height}`
        : imageDefaults.aspectRatio;
    const artifactIntent =
      typeof tool.input.artifactIntent === "string" ? tool.input.artifactIntent : undefined;
    const supersedesShapeIds = Array.isArray(tool.input.supersedesShapeIds)
      ? tool.input.supersedesShapeIds.filter((id): id is string => typeof id === "string")
      : [];
    const artifact =
      artifactIntent || editBaseUrl || supersedesShapeIds.length > 0
        ? {
            ...(artifactIntent ? { intent: artifactIntent } : {}),
            ...(editBaseUrl && { editBaseUrl }),
            supersedesShapeIds,
          }
        : undefined;

    await verifyImageEditBeforeSubmit(tool, ctx);
    if (instruction !== (ctx.currentEditRequest ?? ctx.userMessage))
      throw new Error(
        "The edit instruction changed. Rebuild this generation for the current request.",
      );
    ctx.abortSignal?.throwIfAborted();
    const request = {
      projectId: ctx.projectId,
      prompt: compiled.prompt,
      model,
      referenceImages: compiled.referenceImages,
      ...imageDefaults,
      ...(slot?.generation.quality && { quality: slot.generation.quality }),
      longImage: klingLongImage
        ? agentKlingLongImageOptions(tool.input, compiled.referenceImages ?? [])
        : undefined,
    };
    const metadata = buildAgentTaskMetadata(
      {
        ...compiled.metadata,
        displayPrompt,
        ...(logo.exactLogo ? { exactLogo: logo.exactLogo } : {}),
      },
      ctx,
      tool.toolUseId,
      "generate_image",
      artifact,
    );
    const idempotencyKey = `agent:${ctx.runId}:${tool.toolUseId}`;
    const owner = { userId: ctx.userId, projectId: ctx.projectId };
    const task =
      logo.baseUrl && logo.exactLogo
        ? await composeExistingImage({
            ...owner,
            idempotencyKey,
            request,
            metadata,
            baseUrl: logo.baseUrl,
            exactLogo: logo.exactLogo,
          })
        : await submitGenerationTask(
            {
              ...owner,
              type: "image_generate",
              aiService: ctx.aiService,
              source: "agent",
              request,
              metadata,
            },
            { idempotencyKey, intentText: ctx.userMessage },
          );

    const first = task.results?.[0];
    if (first?.width && first.height) displayAspectRatio = `${first.width}:${first.height}`;
    await publishSubmission(ctx, stream, tool.name, "生成图片", {
      _type: "generation_task_submitted",
      taskId: task.id,
      projectId: ctx.projectId,
      mediaType: "image",
      status: task.status,
      prompt: displayPrompt,
      aspectRatio: displayAspectRatio,
      outputCount: logo.baseUrl ? 1 : imageDefaults.numberOfImages,
      artifactIntent,
      supersedesShapeIds,
    });

    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: logo.baseUrl
        ? `[generate_image] taskId=${task.id} — Finished the composed PNG with no generation charge.`
        : `[generate_image] taskId=${task.id} — Generation task submitted for image.`,
    });
    return {
      status: task.status === "succeeded" ? "success" : "pending",
      taskId: task.id,
      generationTask: {
        taskId: task.id,
        mediaType: "image",
        status: task.status,
        prompt: displayPrompt,
        aspectRatio: displayAspectRatio,
      },
    };
  } catch (error) {
    const failure = getGenerationSubmissionFailure(error, "Failed to submit image generation task");
    await emitActionStatus(stream, "generate_image", "图片生成失败", "error", {
      error: failure.message,
      errorCode: failure.code,
      errorDetails: failure.details,
    });
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[generate_image] Error: ${failure.message}`,
    });
    return {
      status: "error",
      error: failure.message,
      errorCode: failure.code,
      errorDetails: failure.details,
    };
  }
};

export const DECOMPOSITION_MODE_REQUIRED = "DECOMPOSITION_MODE_REQUIRED";
export function resolveDecompositionSubmission(
  ctx: EmitActionContext,
  input: Record<string, unknown>,
): { model: "nano-banana-3" | "bria-ad-delayer" } | { guidance: string } {
  const provider = decompositionOutcome(ctx, input);
  if (provider === "grid") return { guidance: gridSplitDirections(ctx) };
  if (provider === "confirmation_required")
    return { guidance: briaDecompositionUnavailable(ctx) ?? briaDecompositionQuestion(ctx).prompt };
  if (provider === "declined" || provider === "information")
    return { guidance: briaDecompositionInformation(ctx) };
  if (provider === "mode_required") return { guidance: decompositionModeQuestion(ctx).prompt };
  return { model: provider };
}

export const handleDecomposeImage: AgentToolHandler = async (tool, stream, ctx) => {
  const binding = ctx.imageEditBinding;
  const candidate = binding?.toolCallId === tool.toolUseId ? binding.candidates[0] : undefined;
  if (!candidate || binding?.candidates.length !== 1) {
    return rejectUnknownReferences(tool, stream, ctx, [], "图片拆层失败");
  }
  let task: GenerationTaskSummary;
  try {
    const instruction = ctx.currentEditRequest ?? ctx.userMessage;
    const requested = resolveDecompositionSubmission(ctx, tool.input);
    if ("guidance" in requested)
      throw new GenerationTaskSubmissionError(requested.guidance, 409, DECOMPOSITION_MODE_REQUIRED);
    const clearanceError = await requireAgentGenerationClearance(tool, stream, ctx, "图片拆层失败");
    if (clearanceError) return { ...clearanceError, resultSummary: { submissionFailed: true } };
    await verifyImageEditBeforeSubmit(tool, ctx);
    ctx.abortSignal?.throwIfAborted();
    const selection = resolveDecompositionSubmission(ctx, tool.input);
    if ("guidance" in selection)
      throw new GenerationTaskSubmissionError(selection.guidance, 409, DECOMPOSITION_MODE_REQUIRED);
    if (
      instruction !== (ctx.currentEditRequest ?? ctx.userMessage) ||
      selection.model !== requested.model
    ) {
      const guidance = usesChineseCopy({
        responseLanguage: ctx.responseLanguage,
        text: ctx.currentEditRequest ?? ctx.userMessage,
      })
        ? "拆层模型选择已更改，请按当前选择重新发起拆层。"
        : "The layer separation model changed. Submit a new request with your current choice.";
      throw new GenerationTaskSubmissionError(guidance, 409, DECOMPOSITION_MODE_REQUIRED);
    }
    const agent = {
      runId: ctx.runId,
      toolCallId: tool.toolUseId,
      toolName: tool.name,
      ...(candidate.shapeId ? { sourceShapeId: candidate.shapeId } : {}),
    };
    task = await submitGenerationTask(
      {
        type: "image_decompose",
        source: "agent",
        userId: ctx.userId,
        projectId: ctx.projectId,
        aiService: ctx.aiService,
        request: {
          projectId: ctx.projectId,
          imageUrl: candidate.url,
          model: selection.model,
          ...(selection.model === "bria-ad-delayer" ? { textMode: "font" } : {}),
        },
        metadata: { agent },
      },
      { idempotencyKey: `agent:${ctx.runId}:${tool.toolUseId}` },
    );
  } catch (error) {
    const failure = getGenerationSubmissionFailure(
      error,
      "Failed to submit image layer decomposition",
    );
    await emitActionStatus(stream, tool.name, "图片拆层失败", "error", {
      error: failure.message,
      errorCode: failure.code,
      errorDetails: failure.details,
    });
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: failure.message,
    });
    return {
      status: "error",
      error: failure.message,
      errorCode: failure.code,
      errorDetails: failure.details,
      ...(failure.code === "MODEL_EDIT_TARGET_CHANGED"
        ? {}
        : { resultSummary: { submissionFailed: true } }),
    };
  }
  const generationTask = {
    taskId: task.id,
    mediaType: "image" as const,
    status: task.status,
    operation: "decompose" as const,
    ...(candidate.shapeId ? { sourceShapeId: candidate.shapeId } : {}),
  };
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `[decompose_image] taskId=${task.id} — Image layer decomposition submitted.`,
  });
  await publishSubmission(ctx, stream, tool.name, "拆分图层", {
    _type: "generation_task_submitted",
    projectId: ctx.projectId,
    prompt: "",
    aspectRatio: "auto",
    ...generationTask,
  });
  return { status: "pending", taskId: task.id, generationTask };
};

export const handleGenerateVideo: AgentToolHandler = async (tool, stream, ctx) => {
  const selectedReferences = resolveSelectedReferenceImages(
    tool.input.referenceIds,
    availableImageReferences(ctx),
  );
  if (selectedReferences.unknownIds.length > 0) {
    return rejectUnknownReferences(
      tool,
      stream,
      ctx,
      selectedReferences.unknownIds,
      "视频生成失败",
    );
  }
  const clearanceError = await requireAgentGenerationClearance(tool, stream, ctx, "视频生成失败");
  if (clearanceError) return clearanceError;

  try {
    await refreshPricingTariffsIfStale();
    const model = resolveAgentVideoModel(tool.input.modelId, ctx.generationOverrides);
    const modelConfig = resolveApiVideoModelConfig(model);
    if (!modelConfig) {
      throw new GenerationTaskSubmissionError(
        "Unknown generation model",
        400,
        "INVALID_GENERATION_MODEL",
        { modelId: model },
      );
    }
    const imageCount = selectedReferences.images.length;
    const videoInputMode =
      tool.input.videoInputMode === "first-frame"
        ? "first-frame"
        : model !== "pixverse-v7"
          ? undefined
          : tool.input.videoInputMode === "reference" || imageCount > 1
            ? "reference"
            : imageCount === 1
              ? "first-frame"
              : undefined;
    const supportedAspectRatios =
      videoInputMode === "reference" && imageCount > 0
        ? (modelConfig.referenceModeAspectRatios ?? modelConfig.supportedAspectRatios)
        : modelConfig.supportedAspectRatios;
    const defaultAspectRatio = supportedAspectRatios.includes("16:9")
      ? "16:9"
      : supportedAspectRatios[0];
    if (!defaultAspectRatio) {
      throw new GenerationTaskSubmissionError(
        "Unknown generation model",
        400,
        "INVALID_GENERATION_MODEL",
        { modelId: model },
      );
    }
    const requestedAspectRatio = tool.input.aspectRatio;
    const aspectRatio: VideoAspectRatio =
      requestedAspectRatio === undefined
        ? defaultAspectRatio
        : typeof requestedAspectRatio === "string" &&
            supportedAspectRatios.includes(requestedAspectRatio as VideoAspectRatio)
          ? (requestedAspectRatio as VideoAspectRatio)
          : rejectVideoParameter(
              model,
              "aspectRatio",
              `Model ${modelConfig.name} does not support aspect ratio ${String(requestedAspectRatio)}. Supported aspect ratios: ${supportedAspectRatios.join(", ")}.`,
              supportedAspectRatios,
            );
    const defaultDuration =
      modelConfig.defaultDuration !== undefined &&
      modelConfig.supportedDurations.includes(modelConfig.defaultDuration)
        ? modelConfig.defaultDuration
        : modelConfig.supportedDurations.includes(5)
          ? 5
          : Math.min(...modelConfig.supportedDurations);
    const requestedDuration = tool.input.duration;
    if (requestedDuration !== undefined && typeof requestedDuration !== "number") {
      rejectVideoParameter(
        model,
        "duration",
        `Model ${modelConfig.name} does not support duration ${String(requestedDuration)}. Supported durations: ${modelConfig.supportedDurations.join(", ")} seconds.`,
        modelConfig.supportedDurations,
      );
    }
    const duration =
      requestedDuration === undefined ? defaultDuration : (requestedDuration as number);
    if (!Number.isInteger(duration) || !modelConfig.supportedDurations.includes(duration)) {
      rejectVideoParameter(
        model,
        "duration",
        `Model ${modelConfig.name} does not support duration ${String(duration)}. Supported durations: ${modelConfig.supportedDurations.join(", ")} seconds.`,
        modelConfig.supportedDurations,
      );
    }
    const requestedResolution = tool.input.resolution;
    let resolution: VideoResolution | undefined;
    if (requestedResolution !== undefined) {
      if (
        typeof requestedResolution !== "string" ||
        !modelConfig.supportedResolutions?.includes(requestedResolution as VideoResolution)
      ) {
        rejectVideoParameter(
          model,
          "resolution",
          `Model ${modelConfig.name} does not support resolution ${String(requestedResolution)}. Supported resolutions: ${modelConfig.supportedResolutions?.join(", ") || "omit resolution"}.`,
          modelConfig.supportedResolutions,
        );
      }
      resolution = requestedResolution as VideoResolution;
    }
    const requestedAudio = tool.input.audio;
    let audio: boolean | undefined;
    if (requestedAudio !== undefined) {
      if (typeof requestedAudio !== "boolean") {
        rejectVideoParameter(model, "audio", "audio must be true or false.");
      }
      if (!modelConfig.supportsAudio) {
        rejectVideoParameter(
          model,
          "audio",
          `Model ${modelConfig.name} does not support audio generation.`,
        );
      }
      audio = requestedAudio;
    }
    const maxReferenceImages = modelConfig.maxReferenceImages ?? 1;
    assertReferenceLimit(selectedReferences.images.length, maxReferenceImages, modelConfig.name);
    const displayPrompt = stripEmbeddedImageData(String(tool.input.prompt || "")).trim();
    const compiled = compileGenerationContext({
      visibleCopy: tool.input.visibleCopy as string[] | undefined,
      prompt: displayPrompt,
      referenceImages: selectedReferences.images,
      brandContext: ctx.brandContext,
      moodboardContext: ctx.moodboardContext,
      referenceLimit: maxReferenceImages,
      firstFrame: videoInputMode === "first-frame",
    });

    await verifyImageEditBeforeSubmit(tool, ctx);
    ctx.abortSignal?.throwIfAborted();
    const task = await submitGenerationTask(
      {
        type: "video_generate",
        userId: ctx.userId,
        projectId: ctx.projectId,
        aiService: ctx.aiService,
        source: "agent",
        request: {
          projectId: ctx.projectId,
          prompt: compiled.prompt,
          aspectRatio,
          model,
          duration,
          ...(videoInputMode && { videoInputMode }),
          referenceImages: compiled.referenceImages,
          ...(resolution === undefined ? {} : { resolution }),
          ...(audio === undefined ? {} : { audio }),
        },
        metadata: buildAgentTaskMetadata(
          { ...compiled.metadata, displayPrompt },
          ctx,
          tool.toolUseId,
          "generate_video",
        ),
      },
      { idempotencyKey: `agent:${ctx.runId}:${tool.toolUseId}`, intentText: ctx.userMessage },
    );

    await publishSubmission(ctx, stream, tool.name, "生成视频", {
      _type: "generation_task_submitted",
      taskId: task.id,
      projectId: ctx.projectId,
      mediaType: "video",
      status: task.status,
      prompt: displayPrompt,
      aspectRatio,
    });

    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[generate_video] taskId=${task.id} — Generation task submitted for video.`,
    });
    return {
      status: "pending",
      taskId: task.id,
      generationTask: {
        taskId: task.id,
        mediaType: "video",
        status: task.status,
        prompt: displayPrompt,
        aspectRatio,
      },
    };
  } catch (error) {
    const failure = getGenerationSubmissionFailure(error, "Failed to submit video generation task");
    await emitActionStatus(stream, "generate_video", "视频生成失败", "error", {
      error: failure.message,
      errorCode: failure.code,
      errorDetails: failure.details,
    });
    ctx.toolResultTexts.push({
      toolCallId: tool.toolUseId,
      text: `[generate_video] Error: ${failure.message}`,
    });
    return {
      status: "error",
      error: failure.message,
      errorCode: failure.code,
      errorDetails: failure.details,
    };
  }
};

async function rejectUnknownReferences(
  tool: Parameters<AgentToolHandler>[0],
  stream: SSEStream,
  ctx: Parameters<AgentToolHandler>[2],
  unknownReferenceIds: string[],
  label: string,
) {
  const message = "One or more reference IDs are unavailable for this project";
  await emitActionStatus(stream, tool.name, label, "error", {
    error: message,
    errorCode: "MODEL_REFERENCE_NOT_FOUND",
    errorDetails: { unknownReferenceIds },
  });
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `[${tool.name}] Error: ${message}. Use the intended image’s exact catalog or current canvas shape ID. If unavailable, ask the user to select or attach the image before continuing the edit.`,
  });
  return {
    status: "error" as const,
    error: message,
    errorCode: "MODEL_REFERENCE_NOT_FOUND",
    errorDetails: { unknownReferenceIds },
  };
}

export const handleCreateScript: AgentToolHandler = async (tool, stream, ctx) => {
  const shapeId = `shape:${randomUUID()}`;
  await emitCanvasAction(
    stream,
    {
      _type: "create_script",
      shapeId,
      title: String(tool.input.title || ""),
      content: String(tool.input.content || ""),
      primaryArtifact:
        typeof tool.input.primaryArtifact === "string" ? tool.input.primaryArtifact : undefined,
      committedIdentity:
        typeof tool.input.committedIdentity === "string" ? tool.input.committedIdentity : undefined,
      committedConstraints:
        tool.input.committedConstraints &&
        typeof tool.input.committedConstraints === "object" &&
        !Array.isArray(tool.input.committedConstraints)
          ? tool.input.committedConstraints
          : undefined,
      position: tool.input.position as { x: number; y: number } | undefined,
    },
    ctx,
    tool,
  );
  await emitActionStatus(
    stream,
    "create_script",
    `创建脚本「${tool.input.title || "未命名"}」`,
    "dispatched",
  );
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `Dispatched script creation "${tool.input.title || "untitled"}" to the canvas client`,
  });
  return { status: "dispatched" };
};

export const handleUpdateScript: AgentToolHandler = async (tool, stream, ctx) => {
  const append = tool.input.mode === "append";
  await emitCanvasAction(
    stream,
    {
      _type: "update_script",
      shapeId: String(tool.input.shapeId || ""),
      title: !append && tool.input.title != null ? String(tool.input.title) : undefined,
      content: tool.input.content != null ? String(tool.input.content) : undefined,
      mode: append ? "append" : undefined,
      committedIdentity:
        typeof tool.input.committedIdentity === "string" ? tool.input.committedIdentity : undefined,
      committedConstraints:
        tool.input.committedConstraints &&
        typeof tool.input.committedConstraints === "object" &&
        !Array.isArray(tool.input.committedConstraints)
          ? tool.input.committedConstraints
          : undefined,
    },
    ctx,
    tool,
  );
  await emitActionStatus(stream, "update_script", "更新脚本", "dispatched");
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `Dispatched script update for shape ${tool.input.shapeId} to the canvas client`,
  });
  return { status: "dispatched" };
};

export const handleMoveShape: AgentToolHandler = async (tool, stream, ctx) => {
  await emitCanvasAction(
    stream,
    {
      _type: "move_shape",
      shapeId: String(tool.input.shapeId || ""),
      x: Number(tool.input.x ?? 0),
      y: Number(tool.input.y ?? 0),
    },
    ctx,
    tool,
  );
  await emitActionStatus(stream, "move_shape", "移动元素", "dispatched");
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `Dispatched move for shape ${tool.input.shapeId} to (${tool.input.x}, ${tool.input.y})`,
  });
  return { status: "dispatched" };
};

export const handleSelectShape: AgentToolHandler = async (tool, stream, ctx) => {
  await emitCanvasAction(
    stream,
    {
      _type: "select_shape",
      shapeIds: (tool.input.shapeIds as string[]) || [],
    },
    ctx,
    tool,
  );
  await emitActionStatus(stream, "select_shape", "选中元素", "dispatched");
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `Dispatched selection of shapes: ${((tool.input.shapeIds as string[]) || []).join(", ")}`,
  });
  return { status: "dispatched" };
};

export const handleArrangeShapes: AgentToolHandler = async (tool, stream, ctx) => {
  await emitCanvasAction(
    stream,
    {
      _type: "arrange_shapes",
      layout: String(tool.input.layout || "grid"),
      gap: tool.input.gap != null ? Number(tool.input.gap) : undefined,
      fitContent: true,
      positions: (tool.input.positions as unknown[]) || [],
    },
    ctx,
    tool,
  );
  await emitActionStatus(
    stream,
    "arrange_shapes",
    `排列 ${((tool.input.positions as unknown[]) || []).length} 个元素`,
    "dispatched",
  );
  ctx.toolResultTexts.push({
    toolCallId: tool.toolUseId,
    text: `Dispatched ${tool.input.layout} arrangement for ${((tool.input.positions as unknown[]) || []).length} shapes to the canvas client`,
  });
  return { status: "dispatched" };
};

function getGenerationSubmissionFailure(error: unknown, fallback: string) {
  if (error instanceof GenerationTaskSubmissionError) {
    return { message: error.message, code: error.code, details: error.details };
  }
  return {
    message: error instanceof Error ? error.message : fallback,
    code: undefined,
    details: undefined,
  };
}
