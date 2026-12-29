import {
  getNodeFlowImageDraftSettings,
  type NodeFlowNode,
  resolveNodeFlowImageGeneration as resolve,
} from "@repo/shared";
import { isBillingEnabled } from "@/lib/billing-mode";

export { getNodeFlowImageDraftSettings };
export function resolveNodeFlowImageGeneration(
  node: Pick<NodeFlowNode, "draft">,
  referenceImageCount: number,
) {
  return resolve(node, referenceImageCount, isBillingEnabled());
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
