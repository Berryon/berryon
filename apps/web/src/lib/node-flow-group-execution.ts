export {
  collectNodeFlowGroupExecutionRecoveryNodeIds,
  isNodeFlowGroupExecutionNodeDone,
  type NodeFlowExecutionTarget,
  type NodeFlowGroupExecutionOptions,
  type NodeFlowGroupExecutionPlan,
  type NodeFlowGroupExecutionReason,
  type NodeFlowGroupExecutionRunStatus,
  type NodeFlowGroupExecutionStep,
  type NodeFlowRequote,
  type NodeFlowRequotes,
  readNodeFlowGroupExecutionRunStatus,
} from "@repo/shared";

import {
  checkNodeFlowGroupStep as check,
  type NodeFlowDocument,
  type NodeFlowExecutionTarget,
  type NodeFlowGroupExecutionOptions,
  type NodeFlowNode,
  planNodeFlowGroupExecution as plan,
  previewNodeFlowGroupStep as preview,
} from "@repo/shared";
import { isBillingEnabled } from "@/lib/billing-mode";
export function planNodeFlowGroupExecution(
  document: NodeFlowDocument,
  source: string | NodeFlowExecutionTarget,
  options: NodeFlowGroupExecutionOptions = {},
) {
  return plan(document, source, { billingEnabled: isBillingEnabled(), ...options });
}
export function previewNodeFlowGroupStep(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  recovering = false,
) {
  return preview(document, node, recovering, isBillingEnabled());
}
export const checkNodeFlowGroupStep = check;
