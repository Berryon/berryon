import {
  type AIModel,
  aiModelSchema,
  getImageModelConfig,
  type VideoModel,
  videoModelSchema,
} from "@repo/shared";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { DEFAULT_VIDEO_MODEL } from "../ai-images/helpers";
import { AGENT_AUTO_IMAGE_MODEL } from "./generation-defaults";
import type { GenerationOverrides } from "./tool-execution";

export function resolveAgentImageModel(
  requestedModelId: unknown,
  preferences?: GenerationOverrides,
): AIModel {
  for (const candidate of getModelCandidates(
    requestedModelId,
    preferences?.imageModelIds,
    preferences?.imageModelId,
    AGENT_AUTO_IMAGE_MODEL,
  )) {
    const parsed = aiModelSchema.safeParse(candidate);
    if (parsed.success) return parsed.data;
    if (candidate === requestedModelId) throw invalidModel(candidate);
  }
  return AGENT_AUTO_IMAGE_MODEL;
}

export function resolveAgentVideoModel(
  requestedModelId: unknown,
  preferences?: GenerationOverrides,
): VideoModel {
  for (const candidate of getModelCandidates(
    requestedModelId,
    preferences?.videoModelIds,
    preferences?.videoModelId,
    DEFAULT_VIDEO_MODEL,
  )) {
    const parsed = videoModelSchema.safeParse(candidate);
    if (parsed.success) return parsed.data;
    if (candidate === requestedModelId) throw invalidModel(candidate);
  }
  return DEFAULT_VIDEO_MODEL;
}

export function formatAgentModelPreferences(preferences?: GenerationOverrides): string {
  if (!hasModelPreferences(preferences)) return "";

  const lines = [
    "\n## Model Preferences",
    "The user selected these generation model preferences for this request.",
  ];
  appendMediaPreferences(lines, "image", preferences?.imageModelIds, preferences?.imageModelId);
  appendMediaPreferences(lines, "video", preferences?.videoModelIds, preferences?.videoModelId);
  const images = preferences?.imageModelIds?.length
    ? preferences.imageModelIds
    : preferences?.imageModelId
      ? [preferences.imageModelId]
      : [];
  for (const id of images) {
    const parsed = aiModelSchema.safeParse(id);
    if (!parsed.success) continue;
    const model = getImageModelConfig(parsed.data);
    if (model.longImage) lines.push(`- ${id}: omit aspectRatio for long images.`);
    else if (!model.supportsCustomDimensions)
      lines.push(`- ${id} aspect ratios: ${model.supportedAspectRatios.join(", ")}.`);
  }
  if (images.length) {
    lines.push(
      "Check all formats before submitting a set. Use a compatible allowed model. If none supports an explicit user requirement, explain the conflict and ask before changing it. If only a Skill default conflicts, use the nearest supported framing and state your choice.",
    );
  }

  if (preferences?.imageModelIds?.length || preferences?.videoModelIds?.length) {
    lines.push("", "Model selection rules:");
    if (preferences.imageModelIds?.length) {
      lines.push("- generate_image.modelId may only use an ID from Allowed image models.");
    }
    if (preferences.videoModelIds?.length) {
      lines.push("- generate_video.modelId may only use an ID from Allowed video models.");
    }
    lines.push(
      "- Omit modelId when the first allowed model is appropriate; the server applies the fallback.",
    );
  }
  return lines.join("\n");
}

function getModelCandidates(
  requestedModelId: unknown,
  allowedModelIds: readonly string[] | undefined,
  legacyModelId: string | undefined,
  automaticModelId: string,
): string[] {
  const candidates: string[] = [];
  if (typeof requestedModelId === "string") {
    let allowed = allowedModelIds ?? [];
    if (!allowed.length && legacyModelId) allowed = [legacyModelId];
    if (allowed.length && !allowed.includes(requestedModelId)) {
      throw new GenerationTaskSubmissionError(
        "Requested model conflicts with the selected models. Ask the user to update their selection; do not substitute another model.",
        400,
        "MODEL_SELECTION_CONFLICT",
        { requestedModelId, allowedModelIds: allowed },
      );
    }
    candidates.push(requestedModelId);
  }
  if (allowedModelIds?.[0]) candidates.push(allowedModelIds[0]);
  if (legacyModelId) candidates.push(legacyModelId);
  candidates.push(automaticModelId);
  return [...new Set(candidates)];
}

function invalidModel(modelId: string) {
  return new GenerationTaskSubmissionError(
    "Unknown generation model",
    400,
    "INVALID_GENERATION_MODEL",
    { modelId },
  );
}

function hasModelPreferences(preferences?: GenerationOverrides): boolean {
  return Boolean(
    preferences?.imageModelIds?.length ||
      preferences?.videoModelIds?.length ||
      preferences?.imageModelId ||
      preferences?.videoModelId,
  );
}

function appendMediaPreferences(
  lines: string[],
  mediaType: "image" | "video",
  allowedModelIds: readonly string[] | undefined,
  legacyModelId: string | undefined,
) {
  const label = mediaType === "image" ? "Image" : "Video";
  if (allowedModelIds?.length) {
    lines.push(`- Allowed ${mediaType} models (ordered): ${allowedModelIds.join(", ")}`);
    return;
  }
  if (legacyModelId) lines.push(`- ${label} model: ${legacyModelId}`);
}
