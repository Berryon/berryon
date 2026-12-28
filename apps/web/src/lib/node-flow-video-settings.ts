export {
  clampNodeFlowVideoSettings,
  DEFAULT_NODE_FLOW_VIDEO_SETTINGS,
  effectiveNodeFlowVideoDraft,
  getNodeFlowVideoAspectRatios,
  getNodeFlowVideoDraftSettings,
  getNodeFlowVideoModes,
  type NodeFlowVideoModelSwitch,
  type NodeFlowVideoSettingChange,
  type NodeFlowVideoSettingKey,
  resolveNodeFlowVideoGeneration,
  resolveNodeFlowVideoSettings,
  switchNodeFlowVideoModel,
  syncNodeFlowVideoEdges,
  validateNodeFlowVideoClipDurations,
  validateNodeFlowVideoInputCount,
} from "@repo/shared";

import { quoteNodeFlowVideo as quote } from "@repo/shared";
import { env } from "@/env";
export function quoteNodeFlowVideo(input: Parameters<typeof quote>[0]) {
  return env.VITE_SELF_HOST_MODE ? 0 : quote(input);
}
