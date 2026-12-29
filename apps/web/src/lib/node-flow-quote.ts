import {
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowSubmission,
  previewNodeFlowRequest as preview,
  quoteNodeFlowRequest as quote,
} from "@repo/shared";
import { isBillingEnabled } from "@/lib/billing-mode";
export function quoteNodeFlowRequest(request: NodeFlowSubmission["request"]) {
  return quote(request, isBillingEnabled());
}
export function previewNodeFlowRequest(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  useFrozenRequest = false,
) {
  return preview(document, node, useFrozenRequest, isBillingEnabled());
}
