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
import { env } from "@/env";
export function planNodeFlowGroupExecution(
  document: NodeFlowDocument,
  source: string | NodeFlowExecutionTarget,
  options: NodeFlowGroupExecutionOptions = {},
) {
  return plan(document, source, { billingEnabled: !env.VITE_SELF_HOST_MODE, ...options });
}
export function previewNodeFlowGroupStep(
  document: NodeFlowDocument,
  node: NodeFlowNode,
  recovering = false,
) {
  return preview(document, node, recovering, !env.VITE_SELF_HOST_MODE);
}
export const checkNodeFlowGroupStep = check;
