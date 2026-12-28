import {
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowSubmission,
  previewNodeFlowRequest as preview,
  quoteNodeFlowRequest as quote,
} from "@repo/shared";
import { env } from "@/env";
export function quoteNodeFlowRequest(request: NodeFlowSubmission["request"]) {
  return quote(request, !env.VITE_SELF_HOST_MODE);
}
export function previewNodeFlowRequest(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  useFrozenRequest = false,
) {
  return preview(document, node, useFrozenRequest, !env.VITE_SELF_HOST_MODE);
}
