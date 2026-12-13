import type { NodeFlowNode, NodeFlowRunRecord } from "@repo/shared";
import { isNodeFlowRunActive } from "@/lib/node-flow";
import { effectiveNodeFlowVideoDraft } from "@/lib/node-flow-video-settings";

export function getNodeFlowVideoPresentation(
  node: NodeFlowNode,
  run?: NodeFlowRunRecord,
  imageCount = 1,
  options?: { hasAssets: boolean; hasClips: boolean },
) {
  const frozen =
    isNodeFlowRunActive(run) && run?.request.kind === "video" ? run.request.input : null;
  const draft = effectiveNodeFlowVideoDraft(node, imageCount, options);
  let mode = draft.mode;
  if (frozen) {
    mode = "text";
    if (frozen.endImage) mode = "start-end";
    else if (frozen.startImage) mode = "first-frame";
    else if (frozen.referenceImages?.length) mode = "reference";
    mode = frozen.videoInputMode ?? mode;
  }
  const audio = frozen?.audio ?? draft.audio;
  return {
    prompt: frozen?.prompt ?? node.draft.prompt,
    model: frozen?.model ?? draft.model,
    duration: frozen?.duration ?? draft.duration,
    aspectRatio: frozen?.aspectRatio ?? draft.aspectRatio,
    resolution: frozen ? frozen.resolution : draft.resolution,
    // Only models that expose a provider audio field resolve an audio value; keep the field out
    // of the presentation otherwise so capability checks stay explicit.
    ...(audio !== undefined && { audio }),
    mode,
    unsupportedAssets: false,
  };
}
