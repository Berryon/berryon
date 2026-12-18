import {
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowSubmission,
  quoteImageMicroUsd,
} from "@repo/shared";
import { env } from "@/env";
import { getNodeFlowRun, isNodeFlowRunActive, resolveNodeFlowRunInput } from "./node-flow";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings";
import { getNodeFlowReferences, projectNodeFlowPrompt } from "./node-flow-references";
import { quoteNodeFlowVideo, resolveNodeFlowVideoGeneration } from "./node-flow-video-settings";

export function quoteNodeFlowRequest(
  request: NodeFlowSubmission["request"],
  museQuoteAtMs?: number,
) {
  if (env.VITE_SELF_HOST_MODE) return 0;
  if (request.kind === "video") return quoteNodeFlowVideo(request.input, museQuoteAtMs);
  const input = request.input;
  return quoteImageMicroUsd({
    ...input,
    modelId: input.model,
    referenceImageCount: input.referenceImages?.length ?? 0,
  }).microUsd;
}

/** Same generation resolvers as createNodeFlowRun, without allocating or persisting a run. */
export function previewNodeFlowRequest(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  useFrozenRequest = false,
  museQuoteAtMs?: number,
) {
  const run = getNodeFlowRun(document, node.id);
  if (run?.status === "unknown" || (useFrozenRequest && isNodeFlowRunActive(run))) {
    return {
      signature: JSON.stringify(run.request),
      videoInput: run.request.kind === "video" ? run.request.input : undefined,
      microUsd: quoteNodeFlowRequest(run.request, museQuoteAtMs),
      numberOfImages: run.request.kind === "image" ? run.request.input.numberOfImages : undefined,
    };
  }
  const refs = getNodeFlowReferences(document, node.id);
  const sources = refs.map((ref) => ref.nodeId);
  if (node.type === "image") {
    const { prompt, referenceImages } = projectNodeFlowPrompt(node.draft, refs, {
      checkLength: false,
    });
    const { input, microUsd } = resolveNodeFlowImageGeneration(node, referenceImages.length);
    return {
      signature: JSON.stringify([sources, prompt.trim(), input, referenceImages]),
      microUsd,
      numberOfImages: input.numberOfImages,
    };
  }
  const { inputs, assetReferences, prompt } = resolveNodeFlowRunInput(document, node.id);
  const { input } = resolveNodeFlowVideoGeneration(node, inputs, {
    assetReferenceUrls: assetReferences.map((item) => item.media.url),
  });
  return {
    signature: JSON.stringify([sources, prompt.trim(), input]),
    videoInput: input,
    microUsd: quoteNodeFlowVideo(input, museQuoteAtMs),
  };
}
