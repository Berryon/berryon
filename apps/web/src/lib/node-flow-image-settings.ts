import {
  getNodeFlowImageDraftSettings,
  type NodeFlowImageDraft,
  type NodeFlowNode,
  resolveNodeFlowImageGeneration as resolve,
} from "@repo/shared";
import { env } from "@/env";

export { getNodeFlowImageDraftSettings };
export function resolveNodeFlowImageGeneration(
  node: Pick<NodeFlowNode, "draft">,
  referenceImageCount: number,
) {
  return resolve(node, referenceImageCount, !env.VITE_SELF_HOST_MODE);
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
