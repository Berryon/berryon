import { type AIModel, aiModelSchema, getImageModelConfig, type VideoModel } from "@repo/shared";
import { isApiAvailableVideoModel } from "../../lib/catalog-video-model";
import { isDesktopCloud } from "../../lib/desktop-cloud-session";
import {
  assertModelNotRetired,
  GenerationTaskSubmissionError,
} from "../../lib/generation-task-service-helpers";
import { isSelfHostMode } from "../../lib/self-host-mode";
import { DEFAULT_VIDEO_MODEL } from "../ai-images/helpers";
import { AGENT_AUTO_IMAGE_MODEL } from "./generation-defaults";
import type { GenerationOverrides } from "./tool-execution";

export function resolveAgentImageModel(
  requestedModelId: unknown,
  preferences?: GenerationOverrides,
): AIModel {
  if (typeof requestedModelId === "string") assertModelNotRetired(requestedModelId);
  const fallback = isSelfHostMode() && !isDesktopCloud() ? "nano-banana-2" : AGENT_AUTO_IMAGE_MODEL;
  for (const candidate of getModelCandidates(
    requestedModelId,
    preferences?.imageModelIds,
    preferences?.imageModelId,
    fallback,
  )) {
    assertModelNotRetired(candidate);
    const parsed = aiModelSchema.safeParse(candidate);
    if (parsed.success) return parsed.data;
    if (candidate === requestedModelId) throw invalidModel(candidate);
  }
  return fallback;
}

export function resolveAgentVideoModel(
  requestedModelId: unknown,
  preferences?: GenerationOverrides,
): VideoModel {
  const allowedModelIds = (preferences?.videoModelIds ?? []) as readonly string[];
  const legacyModelId = preferences?.videoModelId;
  if (requestedModelId !== undefined && requestedModelId !== null) {
    if (typeof requestedModelId !== "string") throw invalidModel(String(requestedModelId));
    assertModelNotRetired(requestedModelId);
    let allowed = allowedModelIds;
    if (!allowed.length && legacyModelId) allowed = [legacyModelId];
    if (allowed.length && !allowed.includes(requestedModelId)) {
      throw new GenerationTaskSubmissionError(
        "Requested model conflicts with the selected models. Ask the user to update their selection; do not substitute another model.",
        400,
        "MODEL_SELECTION_CONFLICT",
        { requestedModelId, allowedModelIds: allowed },
      );
    }
    if (!isApiAvailableVideoModel(requestedModelId)) throw invalidModel(requestedModelId);
    return requestedModelId as VideoModel;
  }
  const selected = allowedModelIds[0] ?? legacyModelId ?? DEFAULT_VIDEO_MODEL;
  assertModelNotRetired(selected);
  if (!isApiAvailableVideoModel(selected)) throw invalidModel(selected);
  return selected as VideoModel;
}

export function formatAgentModelPreferences(preferences?: GenerationOverrides): string {
  if (!hasModelPreferences(preferences)) return "";

  const lines = ["\n## Model Preferences", "User selections for this request:"];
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
      lines.push(`- ${id} aspect ratios: ${model.supportedAspectRatios.join(",")}.`);
  }
  if (images.length) {
    lines.push(
      "Match each output to an allowed model. If incompatible, ask before changing user requirements. Adapt only defaults and disclose changes.",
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
