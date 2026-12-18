import {
  type NodeFlowImageDraft,
  type NodeFlowNode,
  type NodeFlowVideoDraft,
  quoteVideoMicroUsd,
} from "@repo/shared";
import { env } from "@/env";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings";
import { resolveNodeFlowVideoGeneration } from "./node-flow-video-settings";

// Resolve the proposed settings with the same media as the composer. Omit a price when
// the selected inputs cannot be submitted to this model.
export function imageModelQuote(
  candidate: { count: NodeFlowNode["draft"]["count"]; image: NodeFlowImageDraft },
  referenceImageCount: number,
) {
  if (env.VITE_SELF_HOST_MODE) return null;
  try {
    return resolveNodeFlowImageGeneration(
      { draft: { prompt: "", ...candidate } },
      referenceImageCount,
    ).microUsd;
  } catch {
    return null;
  }
}

export function videoModelQuote(
  video: NodeFlowVideoDraft,
  inputs: Parameters<typeof resolveNodeFlowVideoGeneration>[1],
  assetReferenceUrls: readonly string[],
) {
  if (env.VITE_SELF_HOST_MODE) return null;
  try {
    const { input } = resolveNodeFlowVideoGeneration(
      { draft: { prompt: "", count: 1, video } },
      inputs,
      { assetReferenceUrls },
    );
    return quoteVideoMicroUsd({ ...input, modelId: input.model }).microUsd;
  } catch {
    return null;
  }
}
